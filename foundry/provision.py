"""Create Foundry prompt agents for the AI Governance Hub from foundry/agents.json.

    python foundry/provision.py --dry-run          build every definition and print it; calls nothing
    python foundry/provision.py                    create a new version of each agent in the Foundry project
    python foundry/provision.py --search-docs out.json   write one Azure AI Search document per policy clause

Uses the azure-ai-projects 2.x shapes (PromptAgentDefinition, TextResponseFormatJsonSchema with strict=True,
AzureAISearchTool, WorkIQPreviewTool). Not run against a live project for this sample: verify class names
and arguments against the SDK version you install. Each run creates new agent versions; nothing is
overwritten. Pin the versions you have evaluated.

Requires (for a real run): pip install azure-ai-projects azure-identity
"""

from __future__ import annotations

import argparse
import json
import os
import re
import sys
from pathlib import Path
from typing import Any

FOUNDRY = Path(__file__).resolve().parent
ROOT = FOUNDRY.parent
NON_STRICT_KEYWORDS = {"maxLength", "minLength", "pattern", "minItems", "maxItems", "minimum", "maximum", "$comment", "title", "$schema"}


def load_config() -> dict[str, Any]:
    return json.loads((FOUNDRY / "agents.json").read_text(encoding="utf-8"))


def load_schema(name: str) -> dict[str, Any]:
    return json.loads((FOUNDRY / "schemas" / f"{name}.schema.json").read_text(encoding="utf-8"))


def to_strict(node: Any) -> Any:
    """Same rule as src/schema.js toStrict: drop keywords some strict structured-output modes reject."""
    if isinstance(node, list):
        return [to_strict(n) for n in node]
    if not isinstance(node, dict):
        return node
    out: dict[str, Any] = {}
    for k, v in node.items():
        if k == "properties":
            out[k] = {pk: to_strict(pv) for pk, pv in v.items()}
        elif k not in NON_STRICT_KEYWORDS:
            out[k] = to_strict(v)
    return out


def build_specs(env: dict[str, str] | None = None, include_optional: bool | None = None) -> list[dict[str, Any]]:
    """Plain-dict specs with environment values resolved. No SDK import."""
    env = dict(os.environ if env is None else env)
    cfg = load_config()
    common = (FOUNDRY / "_common.md").read_text(encoding="utf-8").strip()
    specs = []
    for key, a in cfg["agents"].items():
        tools = [dict(cfg["tools"][t], key=t) for t in a["tools"]]
        if a.get("optional"):
            wanted = include_optional if include_optional is not None else all(env.get(t.get("project_connection_env", "")) for t in tools)
            if not wanted:
                continue
        resolved = []
        for t in tools:
            r = {k: v for k, v in t.items() if not k.endswith("_env")}
            for k, v in t.items():
                if k.endswith("_env"):
                    r[k[: -len("_env")]] = env.get(v, f"<{v}>")
            resolved.append(r)
        specs.append({
            "key": key,
            "name": a["name"],
            "description": a["description"],
            "model": env.get(cfg["model_env"]) or f"<{cfg['model_env']}>",
            "instructions": common + "\n\n" + (FOUNDRY / a["instructions"]).read_text(encoding="utf-8").strip(),
            "temperature": a.get("temperature"),
            "schema": a.get("schema"),
            "tools": resolved,
            "preview": bool(a.get("preview")),
            "rai_policy": env.get(cfg["rai_policy_env"]) or None,
        })
    return specs


def to_definition(spec: dict[str, Any]):
    """Convert a spec into azure-ai-projects 2.x model objects."""
    from azure.ai.projects import models as m  # noqa: PLC0415 - optional dependency

    tools = []
    for t in spec["tools"]:
        if t["type"] == "azure_ai_search":
            tools.append(m.AzureAISearchTool(azure_ai_search=m.AzureAISearchToolResource(indexes=[
                m.AISearchIndexResource(project_connection_id=t["project_connection"], index_name=t["index_name"], query_type=t["query_type"], top_k=t["top_k"]),
            ])))
        elif t["type"] == "work_iq_preview":
            tools.append(m.WorkIQPreviewTool(project_connection_id=t["project_connection"]))
        else:
            raise ValueError(f"unknown tool type {t['type']}")
    kwargs: dict[str, Any] = {"model": spec["model"], "instructions": spec["instructions"], "tools": tools or None}
    if spec["temperature"] is not None:
        kwargs["temperature"] = spec["temperature"]
    if spec["schema"]:
        kwargs["text"] = m.PromptAgentDefinitionTextOptions(format=m.TextResponseFormatJsonSchema(
            name=spec["schema"].replace("-", "_"), schema=to_strict(load_schema(spec["schema"])), strict=True,
        ))
    if spec["rai_policy"]:
        kwargs["rai_config"] = m.RaiConfig(rai_policy_name=spec["rai_policy"])
    return m.PromptAgentDefinition(**kwargs)


def search_documents() -> list[dict[str, str]]:
    """One search document per numbered clause in knowledge/, keyed so citations can be checked."""
    docs = []
    for f in sorted((ROOT / "knowledge").glob("AIP-*.md")):
        text = f.read_text(encoding="utf-8").replace("\r\n", "\n")
        meta = dict(re.findall(r"^(\w+):\s*(.*)$", text.split("---")[1], re.M))
        current = None
        for line in text.split("---", 2)[2].split("\n"):
            m = re.match(r"^(\d+\.\d+)\s+(.*)$", line)
            if m:
                current = {"id": f"{meta['policy_id']}-{m.group(1).replace('.', '-')}", "policy_id": meta["policy_id"], "clause": m.group(1), "policy_title": meta.get("title", ""), "content": m.group(2).strip()}
                docs.append(current)
            elif line.startswith("#"):
                current = None
            elif current and line.strip():
                current["content"] += " " + line.strip()
    return docs


def provision(dry_run: bool) -> list[dict[str, str]]:
    specs = build_specs()
    if dry_run:
        for s in specs:
            printable = {k: v for k, v in s.items() if k != "instructions"}
            printable["instructions_chars"] = len(s["instructions"])
            printable["response_schema"] = to_strict(load_schema(s["schema"])) if s["schema"] else None
            print(json.dumps(printable, indent=2)[:4000])
        return [{"name": s["name"], "version": "dry-run"} for s in specs]

    from azure.ai.projects import AIProjectClient  # noqa: PLC0415
    from azure.identity import DefaultAzureCredential  # noqa: PLC0415

    allow_preview = any(s["preview"] for s in specs)
    created = []
    with DefaultAzureCredential() as cred, AIProjectClient(endpoint=os.environ["FOUNDRY_PROJECT_ENDPOINT"], credential=cred, allow_preview=allow_preview) as project:
        for s in specs:
            v = project.agents.create_version(agent_name=s["name"], definition=to_definition(s), description=s["description"], metadata={"solution": "contoso-ai-governance-hub", "schema": s["schema"] or "none"})
            created.append({"name": s["name"], "version": str(v.version)})
            print(f"{s['name']}: version {v.version}")
    return created


def call_impact_assessor(project, agent_name: str, agent_version: str, initiative_payload: dict[str, Any]) -> str:
    """Reference shape for calling the agent. The hub passes the raw text to src/assessment.js guards."""
    openai = project.get_openai_client()
    response = openai.responses.create(
        input=json.dumps(initiative_payload),
        extra_body={"agent_reference": {"type": "agent_reference", "name": agent_name, "version": agent_version}},
    )
    return response.output_text


def main(argv: list[str] | None = None) -> int:
    p = argparse.ArgumentParser(description=__doc__.splitlines()[0])
    p.add_argument("--dry-run", action="store_true", help="print definitions, call nothing")
    p.add_argument("--search-docs", metavar="PATH", help="write Azure AI Search documents for the policy index")
    args = p.parse_args(argv)
    if args.search_docs:
        docs = search_documents()
        Path(args.search_docs).write_text(json.dumps(docs, indent=2), encoding="utf-8")
        print(f"wrote {len(docs)} clause documents to {args.search_docs}")
        return 0
    provision(dry_run=args.dry_run)
    return 0


if __name__ == "__main__":
    sys.exit(main())
