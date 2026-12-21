---
policy_id: AIP-03
title: Information security for AI systems
owner: Chief Information Security Officer
version: 2026.3 (synthetic)
---

# AIP-03 Information security for AI systems

Synthetic policy for a fictional organisation.

## 1 Purpose
1.1 This policy sets the security controls every AI system at Contoso must have.

## 2 Review and identity
2.1 A security review is required for limited and high tier systems, and for any system that uses an external model
or a third-party AI service.
2.2 AI systems authenticate with Microsoft Entra ID. Workloads use managed identities; shared keys are not used. Each
agent has its own identity, recorded in the AI system register.

## 3 Untrusted content and agency
3.1 Content from outside the system (uploaded documents, emails, web pages, retrieved files) is untrusted. It must be
kept apart from instructions and must never be followed as an instruction.
3.2 Agents get the least privilege they need. Tools are allow-listed. No agent may approve, delete, or send outside
Contoso without a person.
3.3 Messages sent by an AI system or its automations go only to approved internal recipients. Anything addressed
outside Contoso is sent by a person.

## 4 Logging
4.1 Telemetry from AI systems records metadata, not content. Content is kept only in the system of record.
