# Architecture decision records

Short records of decisions that shape the code, so a new developer can see
what was decided, why, and what it costs. Format: [Michael Nygard's ADR](https://cognitect.com/blog/2011/11/15/documenting-architecture-decisions).

- Copy `0000-template.md` to the next number.
- Never edit an accepted ADR's decision. To change it, write a new ADR that
  supersedes it, and mark the old one "Superseded by NNNN".

| ADR                                                          | Title                                                             | Status                                             |
| ------------------------------------------------------------ | ----------------------------------------------------------------- | -------------------------------------------------- |
| [0001](0001-record-architecture-decisions.md)                | Record architecture decisions                                     | Accepted                                           |
| [0002](0002-commercial-terms-are-versioned-data.md)          | Commercial terms are versioned data                               | Accepted                                           |
| [0003](0003-es-modules-and-compiled-shared-packages.md)      | ES modules and compiled shared packages                           | Accepted                                           |
| [0004](0004-database-guarantees-as-reference-sql.md)         | Database guarantees as reference SQL (reviewed with Codex)        | Accepted                                           |
| [0005](0005-orm-drizzle.md)                                  | Use Drizzle as the ORM                                            | Accepted                                           |
| [0006](0006-transactional-outbox-and-worker.md)              | Transactional outbox and worker (design reviewed with Codex)      | Accepted                                           |
| [0007](0007-admin-app-is-external.md)                        | The admin app is external                                         | Accepted                                           |
| [0008](0008-phase-0-email-password-login.md)                 | Phase 0 login is email and password; hardening comes later        | Accepted (approval and sign-up superseded by 0010) |
| [0009](0009-local-phase-0-before-uat.md)                     | Local Phase 0 before UAT, staging and live                        | Accepted                                           |
| [0010](0010-partner-access-and-approval.md)                  | Partner sign-up, Melp approval and the staff API                  | Accepted                                           |
| [0011](0011-partner-application-onboarding.md)               | The partner application gates the workspace                       | Accepted (steps after approval: 0013)              |
| [0012](0012-members-join-requests-and-subdomains.md)         | Members, join requests and organization subdomains                | Accepted                                           |
| [0013](0013-onboarding-after-approval-and-payout-details.md) | Onboarding continues after approval: agreement and payout details | Accepted                                           |
