# ADR-019: One Holo, Named by Its App Manifest, Written as Canonical v4

## Status
Proposed, 2026-11-25.

This ADR supersedes:
- ADR-017 §1, so writers emit v4 again;
- ADR-017 §3;
- ADR-018 §2, so v6 is a legacy read format;
- the "Writers emit v6" bullet of ADR-018 §6.

ADR-018 §1, §3, §4, §5 and §7 stand: κ is plain BLAKE3, and SHA-256 is used only at the boundary. ADR-017 §2's roles stand for reading v5 and v6.

It answers ADR-016 open question 5. ADR-016 §2 to §5 apply in full.

## Context
- **Three containers.** An application holo exists in three containers today:
  - canonical HOLO v4 (ADR-016), which is hologram's `hologram-archive` frame;
  - UORC profile 1 (v5, ADR-017);
  - UORC profile 2 (v6, ADR-018).

  prism-code 0.11.4 writes v6 (`sdk/npm/prism-code/src/journey/model-holo.mjs`) and reads all three. hologram reads only HOLO v2 to v4 and refuses UORC by its magic: `hologram-archive` `loader.rs`, and `hologram-cli` `app publish`. UOR-Foundation/compression has not registered profile 2, so a v6 holo opens only in Prism readers (ADR-018, Consequences).

- **Content objects already have one name.** The capability set, guest, view and model keep the same bytes and the same `blake3:` κ in v4, v5 and v6. ADR-017 and ADR-018 both kept object bytes.

- **The application does not.** There are four names in use:

  | Name | v4 | v6 |
  | --- | --- | --- |
  | Application κ | κ of the 356-byte `AppManifest` realization | κ of the `prism/holo/6` JSON manifest (`archive.mjs:515`) |
  | Archive digest | `blake3:` plus the footer, which is BLAKE3 of the body without the footer (`archive.mjs:422`) | κ of the whole file |
  | hologram's store | κ of the whole file | κ of the whole file |
  | OCI | sha256 of the file | sha256 of the file |

  So one application has two application κs, and that breaks every cache, share link, grant and attestation subject keyed by application.

- **The two manifests carry the same facts.** The v6 JSON manifest maps deterministically onto the v4 `AppManifest`:

  | `AppManifest` field | From the JSON manifest |
  | --- | --- |
  | `requires` | the capabilities κ |
  | `primary` | 0 |
  | Layer 0 | the wasm layer: entry `holo_run`, its contract as `aux` |
  | Layer 1 | the view layer: entry `index.html`, surface `portable` as `aux` |
  | Children | none |

  For Calculator, the manifest derived from `Calculator.v6.holo` has κ `blake3:4ed201e5…`, the same as the v4 `application_kappa`. The Holospace shell (`hologram.mjs`) already performs this mapping against pinned vectors.

- **The v4 manifest carries more.** The `AppManifest` realization (`https://hologram.foundation/realization/app-manifest`) is what hologram's store, closure walk, garbage collection, child spawning and capability attenuation operate on. Its IRI gives it domain separation. Only it can express several layers, children, and every layer kind and guest contract: rootfs, tensor plan, inference model, core-wasm@1 and @2, and the component family.

- **Only v4 is shared and specified.** Canonical v4 is the one container both stacks read today. It also carries hologram's tensor and inference sections. Its normative definition is `stdlib/src/Foundation/Holo` (ADR-016 §1), and the v4 wire in `crates/prismpm/src/holo/archive.rs` is generated from it.

  The UORC frame's advantage was reuse of a registered upstream container (ADR-017, Context). Profile 2 is not registered, so v6 does not get that advantage today. The UORC decode budget of 16 objects (ADR-017 §1) is also smaller than an application with children or a fat closure needs.

- **Size.** The cost of v4 is about 900 bytes on Calculator: 24,801 bytes against 23,885. Most of it is the application-directory extension, which restates the manifest.

## Decision
1. **Application identity.** An application's identity is the κ of its canonical `AppManifest` realization, in every container and in every packaging, fat or thin.
   - A JSON manifest is a presentation of it. A reader derives the `AppManifest` from it as the Context table does, and refuses the archive unless every κ the JSON manifest names agrees with the derived manifest.
   - `application_kappa` in provenance and the OCI annotation `foundation.uor.prism.holo.application` carry this κ.
   - For v5, each object's `blake3:` κ is computed from its bytes before deriving.

2. **File κ.** The κ of a file, meaning BLAKE3 of every byte of it, footer or seal included, is a transport name only.
   - It is the `holo` member of a verdict and the `foundation.uor.prism.digest.blake3` annotation.
   - Grants, share links, proof-store keys, replay and memo keys, snapshots and attestation subjects name the application κ and the object κs, never the file κ.
   - The v4 footer stays an integrity check that authenticates nothing (ADR-018 §2). Its value is not an identity.

3. **Container.** Writers emit canonical HOLO v4 (ADR-016 §2), with signed archives as in ADR-016 §4.2: the attestation Extension sits in key order, and stripping it returns the unsigned bytes. Applications and tensor archives share this one frame. Profiles say only which sections an archive holds (ADR-016 §4.1).

4. **Legacy.** Readers accept v5 and v6 only as input to `upgrade_application`, which re-emits canonical v4.
   - Every content object keeps its bytes, so the application κ is unchanged from the κ derived under §1.
   - Only the container, the provenance document and the file κ change.
   - Statements about a v5 or v6 file keep the rules of its format (ADR-017, ADR-018). New statements name the application κ and the object κs.

5. **Guest contracts belong to layers.** `hologram:guest/core-wasm@1`, `@2` and the `component` family are layer `aux` selectors in the `AppManifest`. A container never implies one. hologram's internal container ABI (`hg_init`, `hg_event`) is not a holo layer contract.

## Implementation order
Each step ends in a gate.

1. **Identity derivation.** `archive.mjs` and `crates/prismpm/src/holo` derive the `AppManifest` κ from v4, v5 and v6.
   - *Gate:* shared vectors (`tests/data/holo-app-identity.json`) give the same application κ for each container twin of Calculator and PaymentApproval in JavaScript and Rust. A JSON manifest whose κs disagree with the derived manifest is refused.
   - *Limit:* `Foundation.Holo.V1.Wire.appManifest` writes one layer shape: a `core-wasm@1` guest entered at `holo_run`, then a portable view. A session-world guest (`core-wasm@2` or `@3`, entered at `holo_step`, format revision 2026-11-18) has no `AppManifest` form yet, so step 1 refuses it with `archive.identity` (JavaScript) and `PP3011` (Rust) instead of naming it.
1a. **Every layer shape.** `Foundation.Holo` gains a general `AppManifest` encoder over its closed layer kinds and guest-contract selectors (hologram `realizations.rs`), and the Rust wire is regenerated from it. `hologram:guest/core-wasm@3` is appended to hologram's closed selector set, which today stops at `@2`.
   - *Gate:* the general encoder writes the existing 356 bytes for the `core-wasm@1` shape. A session-world v6 holo gets an application κ in JavaScript and Rust, and the vectors gain such a group.
2. **Writers.** `compose_application`, `journey/model-holo.mjs` and `upgrade_application` emit canonical v4.
   - *Gate:* JavaScript and Rust emit byte-identical v4 for Calculator and PaymentApproval, and two runs are byte-identical. `tests/holo-codec-oracle` accepts the output through hologram's own loader.
3. **Verdict and OCI.** The verdict reports the application κ beside `holo`, and the OCI annotation carries it.
   - *Gate:* the ADR-015 tool run (oras, cosign, Kyverno) on a signed canonical v4, and a pull by application κ from kappa-registry.
4. **Fixtures and pins.** Re-emit the v5 and v6 fixtures and the pinned kernel holo as v4.
   - *Gate:* every re-emitted fixture keeps its application κ and every object κ.
5. **hologram.** ADR-016 §5 step 8: the generated codec, a canonical-only reader, and verified `ContentBlob` labels. This lands in hologram's repository.
6. **Proof.** In `Foundation.Holo`, Lean's kernel proves that decode inverts encode for the application profile and that the application κ is invariant under fat and thin repackaging.

## Consequences
- **Identity is stable from here on.** A later container change cannot rename an application, because the name no longer depends on the container. If compression registers profile 2 and UORC is chosen later, that move keeps every application κ.
- **Applications rebuilt from v6 keep their names.** Their application κ moves from the JSON-manifest κ to the `AppManifest` κ once, and their file κ changes. Content objects keep their bytes.
- **Applications rebuilt from v4 change nothing.** Their application κ was already the `AppManifest` κ.
- **The UORC work becomes reader-only.** `holo/v5.rs` and `src/uorc.mjs` stay, for legacy reading.
- **The Holospace runtime** gets one verifier, one frame and one application name. It is the first consumer.
- **Register first.** Register `holo-app-identity` vectors and any new diagnostic in `model/*.toml` before citing them (AGENTS.md).

## Decided for step 2 (2026-11-26)
- **Session-world applications stay v6 until step 1a lands** (was open question 4). Writers emit canonical v4 for the `core-wasm@1` shape. They keep emitting v6 for a `core-wasm@2` or `@3` guest until `appManifestOf` is generated, then emit v4 for every shape. Step 2 does not wait for step 1a.
- **A v4 holo carries `prismpm/model-provenance/3`** in its prismpm-model extension (was open question 3). Every κ in it is a `blake3:` label, as ADR-018 §1 requires, so no object gets a second name. Readers accept `/1` in a legacy v4 holo and `/3` in a canonical one.
- **The application-directory extension stays** (was open question 2). hologram, foundry and the PrismPM oracles read the `15, 8, 14, 14, 16…` layout. Retiring the extension is a later byte change of its own.
- **Every canonical v4 holo embeds its JSON manifest**, the `prism/holo/6` object of a v6 holo, byte for byte, as the extension `https://uor.foundation/extension/prism-holo-manifest/v1`.
  - It is the only record of the application's `name`, its SDK `basis`, and the role, κ and length of each object, so v4 loses nothing v6 held.
  - It is a presentation (§1): a reader refuses the holo unless the `AppManifest` derived from it equals the `AppManifest` section, and every object row names a blob of the holo.
  - It costs one section, about 1 KB. Readers that expect exactly eight sections (hologram, foundry, the PrismPM oracles) learn the new extension.
- **A v6 holo's optional snapshot and sources objects become `ContentBlob` sections** of the v4 holo. Each is labelled by its `blake3:` κ, sorted with the other blobs (ADR-016 §2.5), and named by its row in the embedded manifest, as in v6. Fat and thin packaging (ADR-016 §4.1) treat them like any other blob.

## Open questions
1. For how many releases do readers keep accepting v5 and v6?

## References
- PrismPM `docs/adr/016-holo-canonical-bytes-and-version-policy.md` §1 to §5, open question 5
- PrismPM `docs/adr/017-holo-v5-uorc-archive.md`, `docs/adr/018-blake3-content-address.md`
- PrismPM `sdk/npm/prism-code/src/archive.mjs` (v4 reader, `holoDigest`, v6 identities), `src/uorc.mjs`, `src/journey/model-holo.mjs`
- PrismPM `tests/holo-codec-oracle/src/main.rs`
- hologram `crates/hologram-archive/src/format.rs`, `writer.rs` (`assemble`: u8 kind, seven zero bytes, u64 offset, u64 length; BLAKE3 footer), `loader.rs`
- hologram `crates/hologram-space/src/realizations.rs` (`AppManifest`, `LayerKind`, guest-contract selectors)
