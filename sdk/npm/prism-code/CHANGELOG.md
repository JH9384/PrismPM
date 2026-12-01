# Changelog

Every release of `prism-code` from 0.2.0 on has an entry here, newest first.
Entries use the four headers [STABILITY.md](../../../STABILITY.md) section 2 sets.
Version 0.1.0 was a canonicalization library with no entry here; its API lives on at `prism-code/canonical`.

To move to 1.0, read the [migration guide](../../../docs/site/migration/to-1-0.md).

## [0.11.14](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.13...prism-code-v0.11.14) (2026-12-01)

### Features Added

* **prism-ide:** load the Holospace Agent extension under a holospace ([#949](https://github.com/UOR-Foundation/prismpm/issues/949)) ([05cf75d](https://github.com/UOR-Foundation/prismpm/commit/05cf75d4b54ae0f3de8ea5afecdcf56451f18074))

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** the reference evaluator runs Result like the prover ([#950](https://github.com/UOR-Foundation/prismpm/issues/950)) ([eb76904](https://github.com/UOR-Foundation/prismpm/commit/eb7690460c48cbd7a74c30bc4905086986e8667e))

## [0.11.13](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.12...prism-code-v0.11.13) (2026-12-01)

### Breaking Changes

None.

### Bugs Fixed

* **lean-prover:** prove models with Result, list primitives and implication; lock --toolchain ([#946](https://github.com/UOR-Foundation/prismpm/issues/946)) ([c491bcb](https://github.com/UOR-Foundation/prismpm/commit/c491bcb0ca46cbd83e59843a04197a3d5112dcf0))
* **prism-code:** allow the 6 KiB [#946](https://github.com/UOR-Foundation/prismpm/issues/946) added to the package ([#947](https://github.com/UOR-Foundation/prismpm/issues/947)) ([ed27478](https://github.com/UOR-Foundation/prismpm/commit/ed274786eb1c064b9de092b4b54ab548d4db75d9))

### Other Changes

* **prism-code:** every release's notes carry its BLAKE3 labels ([#945](https://github.com/UOR-Foundation/prismpm/issues/945)) ([ebffbf5](https://github.com/UOR-Foundation/prismpm/commit/ebffbf5c7c55d54e09fcb1cfdb1fab2c18054c24))

## [0.11.12](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.11...prism-code-v0.11.12) (2026-11-30)


### Features Added

* **prism-code:** BLAKE3 throughout: IPFS CIDs by BLAKE3, and the label of the package that is running ([#943](https://github.com/UOR-Foundation/prismpm/issues/943)) ([1c39727](https://github.com/UOR-Foundation/prismpm/commit/1c39727c8779ab6728dcfd1132417c257fd54e29))

### Breaking Changes

None.

## [0.11.11](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.10...prism-code-v0.11.11) (2026-11-30)

### Breaking Changes

None.


### Bugs Fixed

* **prism-code:** serve() with no holospace shell no longer throws ([#941](https://github.com/UOR-Foundation/prismpm/issues/941)) ([9ef6c00](https://github.com/UOR-Foundation/prismpm/commit/9ef6c00e8dd072c18494882c0b9c8abfc50e4961))

## [0.11.10](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.9...prism-code-v0.11.10) (2026-11-30)


### Features Added

* **prism-code:** everything prism-code pins comes from IPFS, never GitHub ([#937](https://github.com/UOR-Foundation/prismpm/issues/937)) ([9da6d89](https://github.com/UOR-Foundation/prismpm/commit/9da6d89aee9898c7b74173fac5ddba338d287250))

### Breaking Changes

None.

## [0.11.9](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.8...prism-code-v0.11.9) (2026-11-30)

### Features Added

* **ide:** in a holospace, the app's preview is open beside the code from the start ([#935](https://github.com/UOR-Foundation/prismpm/issues/935)) ([7733f8b](https://github.com/UOR-Foundation/prismpm/commit/7733f8b25a17115198ef2f367df37cf69c4fc940))
* **prism-code:** build says what a first open downloads, by part, against a 200 KB budget ([#930](https://github.com/UOR-Foundation/prismpm/issues/930)) ([a38d275](https://github.com/UOR-Foundation/prismpm/commit/a38d275bc379bd90d02e44487692329cf75eefa3))

### Breaking Changes

None.

### Bugs Fixed

* **lean-prover:** lower append over bytes, so a model that builds its response is proved ([#928](https://github.com/UOR-Foundation/prismpm/issues/928)) ([5b50aeb](https://github.com/UOR-Foundation/prismpm/commit/5b50aeb6106041138c51dc2a75e38003a6badfb2))
* **prism-code:** a guest that frees memory, native SHA-2 jets, and a prover that survives deep decides and conjunctions ([#931](https://github.com/UOR-Foundation/prismpm/issues/931)) ([93f5640](https://github.com/UOR-Foundation/prismpm/commit/93f5640c6014c9a4700ec5f5c0069b3f6e50d444))
* **prism-code:** open built apps on the Holospace page, now at hologram-technologies.github.io/holospace ([#938](https://github.com/UOR-Foundation/prismpm/issues/938)) ([7a9deb7](https://github.com/UOR-Foundation/prismpm/commit/7a9deb7279c10cfe9be7af265171f4f134e93a90))
* **prism-code:** the IDE runs a build's guest replays in a worker of their own ([#933](https://github.com/UOR-Foundation/prismpm/issues/933)) ([a719646](https://github.com/UOR-Foundation/prismpm/commit/a719646a0a46707ee6d470cde5a1ac20dca01cc7))
* **prism-code:** the IDE site says when it is ahead of the release, and keeps each release's build by version ([#934](https://github.com/UOR-Foundation/prismpm/issues/934)) ([5d6b544](https://github.com/UOR-Foundation/prismpm/commit/5d6b5448b4afdc7937a48a19690191d6ed4b88f9))

### Other Changes

* **prism-code:** the archive reader hashes each byte once, and loadArchive takes only its own parses ([#932](https://github.com/UOR-Foundation/prismpm/issues/932)) ([642257c](https://github.com/UOR-Foundation/prismpm/commit/642257cc85e6d5d5b20dc98b435c4caf0322c543))

## [0.11.8](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.7...prism-code-v0.11.8) (2026-11-27)


### Features Added

* **prism-code:** init names the command that shares an app, and push prints the command that runs it ([#925](https://github.com/UOR-Foundation/prismpm/issues/925)) ([796ca49](https://github.com/UOR-Foundation/prismpm/commit/796ca491f1dd6102e9319b193cf2bec90f1ebecd))
* **prism-code:** run in a project is one window: watched, with the IDE shown and its saves written to disk ([#926](https://github.com/UOR-Foundation/prismpm/issues/926)) ([1cc809e](https://github.com/UOR-Foundation/prismpm/commit/1cc809ea4cc028794086aa90ac6af32fcc01ef88))
* **prism-code:** the IDE compares its workspace at once when the holospace says files changed ([#927](https://github.com/UOR-Foundation/prismpm/issues/927)) ([d6eec8a](https://github.com/UOR-Foundation/prismpm/commit/d6eec8abb9116baeaa4470922b74bb9a99cbb499))

### Breaking Changes

None.

## [0.11.7](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.6...prism-code-v0.11.7) (2026-11-27)


### Features Added

* **prism-code:** over holospace-ide/1 the IDE opens the app's own holo, and its View as run.open gives it ([7e34c91](https://github.com/UOR-Foundation/prismpm/commit/7e34c917f76c7f325c8d3363df3690835890c6c0))
* **prism-code:** Prism IDE in a holospace across an origin, over holospace-ide/1 ([35fb54c](https://github.com/UOR-Foundation/prismpm/commit/35fb54cadd7a73a52fd840b265c156a8d6b2364f))
* **prism-code:** run &lt;owner&gt;/&lt;repository&gt; runs the app the Prism registry lists under that name ([#922](https://github.com/UOR-Foundation/prismpm/issues/922)) ([fedd8c3](https://github.com/UOR-Foundation/prismpm/commit/fedd8c3c71f8fbe5f1c8fc1ec27a607194f6be48))
* **prism-code:** the IDE site serves a build pinned by its label at /b/&lt;label&gt;/ ([ad7b258](https://github.com/UOR-Foundation/prismpm/commit/ad7b258151a35bd713bf10107d9213b4cf4c1697))
* **prism-code:** the IDE takes its holospace over holospace-ide/1, from its own origin ([90f9c98](https://github.com/UOR-Foundation/prismpm/commit/90f9c98386ef3c51e6bf67f670045d1623d4e3a4))

### Breaking Changes

None.

## [0.11.6](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.5...prism-code-v0.11.6) (2026-11-26)


### Features Added

* **holo:** re-emit a holo v5 or v6 as canonical v4, and read it back ([b6157d7](https://github.com/UOR-Foundation/prismpm/commit/b6157d743644a844ab480ae86f12998fbebd80e5))
* **holo:** re-emit a holo v5 or v6 as canonical v4, and read it back ([47614ba](https://github.com/UOR-Foundation/prismpm/commit/47614babbe5e33ff158f1d980d571f2fbf299a3e))
* **holo:** sign a canonical v4 holo, with its attestation in key order ([5136d97](https://github.com/UOR-Foundation/prismpm/commit/5136d979c2a6e7025d07a081692136aebb5dae41))
* **holo:** sign a canonical v4 holo, with its attestation in key order ([47cd4ed](https://github.com/UOR-Foundation/prismpm/commit/47cd4ed4e8e18aad1c50eec5bcae4f490a484b04))
* **prism-code:** init names the one command that starts everything, and takes a name in words ([#918](https://github.com/UOR-Foundation/prismpm/issues/918)) ([b1a89a8](https://github.com/UOR-Foundation/prismpm/commit/b1a89a85e4c881d15d0d85913acd407a2b799521))
* **prism-code:** Prism IDE moves a project made before the toolchain moved to the pinned one ([05a39e1](https://github.com/UOR-Foundation/prismpm/commit/05a39e1a6d4bc6b1d8149191f9042a4df2b89f1d))
* **prism-code:** Prism IDE moves a project made before the toolchain moved to the pinned one ([6a6935b](https://github.com/UOR-Foundation/prismpm/commit/6a6935b014dbdde7b6a003ee6e6770f3d868e407))
* **prism-code:** run and system info say which holospace they use ([#920](https://github.com/UOR-Foundation/prismpm/issues/920)) ([4ec9d5b](https://github.com/UOR-Foundation/prismpm/commit/4ec9d5bb4e2d83303ed0779611ae92b3c1b598ee))
* **prism-code:** watch keeps game state, a project pins its prism-code, build repairs its lock, eval --as-vector, references carry models, a speed gate ([669dd32](https://github.com/UOR-Foundation/prismpm/commit/669dd32f88755cc8192952e3e878131bd7da46e2))

### Breaking Changes

None.


### Bugs Fixed

* **holo:** the generator goldens and a reviewed package allowance for the canonical v4 writer ([0c44186](https://github.com/UOR-Foundation/prismpm/commit/0c44186ee4026c1a2facb55fbbabf4de9a605e04))
* **prism-code:** run opens on the newest holospace release, not the one before ([#916](https://github.com/UOR-Foundation/prismpm/issues/916)) ([f9b01fa](https://github.com/UOR-Foundation/prismpm/commit/f9b01fafd2b29b95a68004d5d382b8ad9dc58684))


### Other Changes

* **prism-code:** the speed gate replaces the template's App.lex.tex, its entrypoint since [#907](https://github.com/UOR-Foundation/prismpm/issues/907) ([6620a53](https://github.com/UOR-Foundation/prismpm/commit/6620a53a02155df898ca596e102c4dd275d3ad61))

## [0.11.5](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.4...prism-code-v0.11.5) (2026-11-26)

### Features Added

* **prism-code:** holo:// links over Prism stores, and a model's proofs found once and checked everywhere ([2ecd2cd](https://github.com/UOR-Foundation/prismpm/commit/2ecd2cd3992ad4d4a35a1c23d83f5b41e2ea87e4))
* **prism-code:** holo:// links resolve over Prism stores; a model's proofs are found once and checked everywhere ([d23cee1](https://github.com/UOR-Foundation/prismpm/commit/d23cee16258f7c831c25877b776d0cb8b1a41065))
* **prism-code:** init &lt;name&gt; writes the template's app under the app's name ([ee49975](https://github.com/UOR-Foundation/prismpm/commit/ee49975ccb4abad51d99228f61d8311a8987d43e))
* **prism-code:** init &lt;name&gt; writes the template's app under the app's name ([a046aba](https://github.com/UOR-Foundation/prismpm/commit/a046abad8a274bbf9c580a5c9e5d012b78040825))
* **prism-code:** the design system is the page's choice; any page builds as its author drew it ([#909](https://github.com/UOR-Foundation/prismpm/issues/909)) ([ce24645](https://github.com/UOR-Foundation/prismpm/commit/ce246451b2e5e36b505351caf3232c9c8437981d))

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** register the new files, their size, and narrow the retired-handler check to the handler ([1c487b4](https://github.com/UOR-Foundation/prismpm/commit/1c487b473a354671386eb90ef21c33359a4c235c))

## [0.11.4](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.3...prism-code-v0.11.4) (2026-11-25)

### Features Added

* **prism-code:** any host can show an app for editing, the holospace among them ([1992fa8](https://github.com/UOR-Foundation/prismpm/commit/1992fa8fff7cf7dce1dbbc9f08771bbeb4284d0d))
* **prism-code:** check reuses a judged model, run opens the browser and says what it builds ([c4b7d0e](https://github.com/UOR-Foundation/prismpm/commit/c4b7d0e004e22421dd1e366d0a1ebaf31f536aac))
* **prism-code:** one prompt to a running app, an edit live in under a second, push gives one link ([f0dfda9](https://github.com/UOR-Foundation/prismpm/commit/f0dfda9e98fa56e815327edf6555a861ab85b547))
* **prism-code:** one prompt to a running app: eval, exact-form diagnostics, a stateful card, run into the holospace ([9f3fa39](https://github.com/UOR-Foundation/prismpm/commit/9f3fa391f399a8f0b1b16662f7b08522d7940b8f))
* **prism-code:** run --watch serves an edit in under a second; push github: gives one link anyone opens ([1855cb0](https://github.com/UOR-Foundation/prismpm/commit/1855cb07fe4b8aeb62e3dcd6802b80f8a8498bb0))
* **prism-code:** the IDE shows an app's template project as the template keeps it ([#900](https://github.com/UOR-Foundation/prismpm/issues/900)) ([7b7e17f](https://github.com/UOR-Foundation/prismpm/commit/7b7e17f778999817b0a850b31c19ecfaed2b0a17))

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** push to GitHub is a client concern, kept out of the images module ([b5e4e51](https://github.com/UOR-Foundation/prismpm/commit/b5e4e5198e0e9907944fba78e459cf4a4fbf6b80))
* **prism-code:** run serves the holospace page from what it keeps, so an open after the first is instant ([eae6749](https://github.com/UOR-Foundation/prismpm/commit/eae674973e2e8cde6c3314ad89ad786f12c8ce53))
* **prism-code:** run serves the holospace page from what it keeps, so an open after the first is instant ([32fda0d](https://github.com/UOR-Foundation/prismpm/commit/32fda0d000af455d54a72fc82be5814fc784d76a))

### Other Changes

* **prism-code:** the IDE opens and rebuilds an app without redoing work it already did ([#901](https://github.com/UOR-Foundation/prismpm/issues/901)) ([42cc330](https://github.com/UOR-Foundation/prismpm/commit/42cc3304fadb641b0edeabb91b0b000b64a4f32e))

## [0.11.3](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.2...prism-code-v0.11.3) (2026-11-24)

### Features Added

* **ide:** an app opened in its holospace opens its model from its own holo ([ba529ee](https://github.com/UOR-Foundation/prismpm/commit/ba529ee664b08ad9fcaaaba70687d9729c713972))
* **ide:** an app opened in its holospace opens its model from its own holo ([0ab4f02](https://github.com/UOR-Foundation/prismpm/commit/0ab4f02a67bba65d5fdc7117d5e32a563e34d4e4))
* **ide:** in an app's holospace the IDE is the code and the app, with nothing above them ([068a3b0](https://github.com/UOR-Foundation/prismpm/commit/068a3b0107dd7c230ab4fc32b57fc9c8de9dc8ee))
* **ide:** in an app's holospace the IDE is the code and the app, with nothing above them ([8f44def](https://github.com/UOR-Foundation/prismpm/commit/8f44def53763e72bd4870563ab453c9edfe6d13e))
* **ide:** in an app's holospace the IDE shows the app, and says only what the person acts on ([7fc6ea5](https://github.com/UOR-Foundation/prismpm/commit/7fc6ea51f8a2c720a962096ed7aacd708e167540))
* **ide:** the app's own page comes from its holo too, so the IDE builds and previews the app itself ([211d8a0](https://github.com/UOR-Foundation/prismpm/commit/211d8a026ad3bcc049c11951479ee5a477181ede))
* **prism-code:** edit an app's page on screen where it runs (DK-53) ([26a4efd](https://github.com/UOR-Foundation/prismpm/commit/26a4efd4d4d058f32c0e7c62d0af87beae77bfbc))
* **prism-code:** every app's page is built from one design system (DK-54) ([b7abc67](https://github.com/UOR-Foundation/prismpm/commit/b7abc67e1d51ccf512d619e6f8c9f6568b1ce677))
* **prism-code:** every app's page is built from one design system, with shadcn/ui's components from source (DK-54) ([9c52e76](https://github.com/UOR-Foundation/prismpm/commit/9c52e76e5a433665c6432ed666262059ac6e9e08))
* **prism-code:** on-screen style edits use the design system's token catalogue ([f45310a](https://github.com/UOR-Foundation/prismpm/commit/f45310af4a9eaf49013d673d5557a0f57c28f708))
* **prism-code:** run opens the app framed in its own holospace, from this machine ([1b8381f](https://github.com/UOR-Foundation/prismpm/commit/1b8381f68ee3f118ae9c8704df5b27f6a972146f))
* **prism-code:** run opens the app framed in its own holospace, from this machine ([f3894fa](https://github.com/UOR-Foundation/prismpm/commit/f3894fae3893f75076afe41937dec65f38f1c725))
* **prism-code:** shadcn's rule order and inherited classes kept; two more reference apps ([c4f25b4](https://github.com/UOR-Foundation/prismpm/commit/c4f25b4fc8bb0c3483e15d5e0ee2707bd090f024))
* **prism-code:** the catalogue's components are shadcn/ui's own, compiled from its source ([0e2e8bc](https://github.com/UOR-Foundation/prismpm/commit/0e2e8bc8451bc55d2cd854dad542f3393f144dc4))
* **prism-code:** the design system gains the craft measured in Lovable's output ([e0a40a2](https://github.com/UOR-Foundation/prismpm/commit/e0a40a2e5cd43a7bcdb8cfd9413b44b45f224883))

### Breaking Changes

None.

### Bugs Fixed

* close the DK-53 conformance case and the DK-54 ledger row the merge ran together; reference-app fixes ([f6d60ec](https://github.com/UOR-Foundation/prismpm/commit/f6d60ec4c69d7649c0c2adfbebe668c8123be67b))
* **docs:** the skill and the CLI page say "the default brand" ([066b6a6](https://github.com/UOR-Foundation/prismpm/commit/066b6a6278a93fad78fd7c842a654d48a0f1d951))
* **prism-code:** tables collapse their borders as shadcn's table expects; chart money in full below ten thousand ([9ca4efb](https://github.com/UOR-Foundation/prismpm/commit/9ca4efbd6117fde9a7a344350bb41da9deb80b12))
* **prism-code:** the starter page says why the template's model answers invalid request ([5cc802a](https://github.com/UOR-Foundation/prismpm/commit/5cc802a1c39c7fd03319f62595287c78684c11c5))

### Other Changes

* **examples:** four reference apps built on the design system, each rebuilt from init ([9913b99](https://github.com/UOR-Foundation/prismpm/commit/9913b997b434379fd2a633afb646ae6babc18455))
* **model:** the developer view's bindings written again with the word design; shadcn's breakpoint rules kept ([81d444e](https://github.com/UOR-Foundation/prismpm/commit/81d444e0c075c9d6b8cdbc9e6c7947f6a9fe70f6))
* **prism-code:** the capabilities run test reads run's first three lines ([9bb41f0](https://github.com/UOR-Foundation/prismpm/commit/9bb41f060003c31595ebb5ad3b9234771232bad3))

## [0.11.2](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.1...prism-code-v0.11.2) (2026-11-24)

### Features Added

* **ide:** the app's preview is an editor tab to the side, as in VS Code ([31fc5a9](https://github.com/UOR-Foundation/prismpm/commit/31fc5a9a673abcd59acb45dd43cfc6f0de683d89))
* **prism-code:** an app ships its own page from view/, and init starts every app with one ([2a21023](https://github.com/UOR-Foundation/prismpm/commit/2a2102301e37f560c0d230525640b73e019055ea))
* **prism-code:** an app ships its own page from view/, and init starts every app with one ([6e59c4c](https://github.com/UOR-Foundation/prismpm/commit/6e59c4c17f8772625c6b92cd318cfcc789e288ed))

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** init writes the same starter page for every app ([1f03318](https://github.com/UOR-Foundation/prismpm/commit/1f033188e9a2d755ae0152dcd9df025fdb3012ae))

### Other Changes

* **prism-code:** a rebuild of the same guest and model reuses their comparison ([4aabb85](https://github.com/UOR-Foundation/prismpm/commit/4aabb8571f76b2a7bfdd7d5d0cdcc7d8fb95ef85))

## [0.11.1](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.11.0...prism-code-v0.11.1) (2026-11-23)

### Features Added

* **holo:** v6 carries its proof record and sources; reproved and sources claims ([bb70b8f](https://github.com/UOR-Foundation/prismpm/commit/bb70b8f8551f0b6660bbfa1235e5535eb530d88a))
* **holo:** v6 carries its snapshot and sources; reproved and sources claims are run again by the verifier ([b58fd12](https://github.com/UOR-Foundation/prismpm/commit/b58fd12ca745417a380f4173d5f60a49389bfbab))
* **ide:** a control's edge at rest is the kit's subtle text grey ([ee9480c](https://github.com/UOR-Foundation/prismpm/commit/ee9480c34fd3cfb431de125f1b096dc04fdb3476))
* **ide:** a theorem that is not proved is marked where the package places it, with what to do ([877bb45](https://github.com/UOR-Foundation/prismpm/commit/877bb4544ca15e8cd5f51917e57354f4b3e22e31))
* **ide:** a theorem that is not proved is marked where the package places it, with what to do ([3b50271](https://github.com/UOR-Foundation/prismpm/commit/3b502711d7fb5260499bcb92ee7ab514202cd274))
* **ide:** admit the rule-table kernel and the rule judge by BLAKE3 label where one is given ([ac1b096](https://github.com/UOR-Foundation/prismpm/commit/ac1b09607f65d51a4e9f413fdb4e104d90873f39))
* **ide:** admit the rule-table kernel and the rule judge by BLAKE3 label where one is given ([ce74f12](https://github.com/UOR-Foundation/prismpm/commit/ce74f12972a7ad77b5659eb71dfc0c4a1e33a5ef))
* **ide:** build and verify in the terminal ([b58339f](https://github.com/UOR-Foundation/prismpm/commit/b58339fc4aa648259142c69eded67052e5df2ae4))
* **ide:** build and verify in the terminal ([c257081](https://github.com/UOR-Foundation/prismpm/commit/c2570810442816da009058598886c0f6c9dc57da))
* **ide:** code is coloured as Dark+ colours it, in VS Code's own font ([7ebdd7e](https://github.com/UOR-Foundation/prismpm/commit/7ebdd7e63f292f5174fd7a8ef77bbc54cf356a6e))
* **ide:** live mode shows the proved app as the model is edited ([cbc1401](https://github.com/UOR-Foundation/prismpm/commit/cbc140135584e5b8788bdd9e4752620305f9a8d4))
* **ide:** live mode shows the proved app as the model is edited ([69744f8](https://github.com/UOR-Foundation/prismpm/commit/69744f8ec2e55d1ac3bc359ab56eb38d1b64fd6d))
* **ide:** open a project folder once, and work in its own holospace ([46fb57c](https://github.com/UOR-Foundation/prismpm/commit/46fb57ca1ac12d8109c37d79651ce55c38beaaf5))
* **ide:** open a project folder once, and work in its own holospace ([8fbdc6f](https://github.com/UOR-Foundation/prismpm/commit/8fbdc6ffbd44fe45026bd62123e3b5a55564576c))
* **ide:** read the kernel's binding by BLAKE3 label too ([836a3e3](https://github.com/UOR-Foundation/prismpm/commit/836a3e3d638ccc3c296b3939b541f712f41985c7))
* **ide:** say what a holospace answers: replaced or not, its limits, a stopped request ([dbf0b66](https://github.com/UOR-Foundation/prismpm/commit/dbf0b66a19468f904be9e397c91edb8592a9584e))
* **ide:** say what a holospace answers: replaced or not, its limits, a stopped request ([ff8bb71](https://github.com/UOR-Foundation/prismpm/commit/ff8bb712f8da0194d024f5ccf1cd3047bf5070e6))
* **ide:** say when an app's session has ended, in the holospace's own meanings ([b8dc07b](https://github.com/UOR-Foundation/prismpm/commit/b8dc07bfdfeb11be90b2f34fb454d82234e92625))
* **ide:** Search, Settings, Keyboard Shortcuts, Outline, Output, Snippets, as in VS Code ([6c96c55](https://github.com/UOR-Foundation/prismpm/commit/6c96c55a70f60248e30b0f403466bb974c355eac))
* **ide:** Search, Settings, Keyboard Shortcuts, Outline, Output, Snippets, as in VS Code ([97aba13](https://github.com/UOR-Foundation/prismpm/commit/97aba13e46e4485674448b6cf63400e72d97876d))
* **ide:** tabs belong to the open project; File: Open Folder… with VS Code's keys ([52c32e2](https://github.com/UOR-Foundation/prismpm/commit/52c32e224e459d3518199b3623e93cde69f153fd))
* **ide:** tabs belong to the open project; File: Open Folder… with VS Code's keys ([0582d62](https://github.com/UOR-Foundation/prismpm/commit/0582d6214810dea1aaf4a572d9ecb41e8d95f1db))
* **ide:** the code area's ground and selection are Dark+'s ([03c0330](https://github.com/UOR-Foundation/prismpm/commit/03c03309eff34edb8216cb5699a7e6bd8a6a246a))
* **ide:** the IDE's rule-app records name their judge by BLAKE3 label ([feff15b](https://github.com/UOR-Foundation/prismpm/commit/feff15b0b9b2746301e0f7944287f91c84aea411))
* **ide:** the IDE's rule-app records name their judge by BLAKE3 label ([cabddd4](https://github.com/UOR-Foundation/prismpm/commit/cabddd40ab8fca2d20d84670868a73b70f4147e2))
* **ide:** the workbench fills the window; the app and push/pull move to a side pane ([2613e05](https://github.com/UOR-Foundation/prismpm/commit/2613e05c24787d8dcc5f8b17aebeaa9a2280e64d))
* **ide:** the workbench fills the window; the app and push/pull move to a side pane ([83487d2](https://github.com/UOR-Foundation/prismpm/commit/83487d2bb565007859d97418f025d8cd7c570b20))
* **ide:** the workbench opens in a theme generated from the Hologram brand kit ([af2b565](https://github.com/UOR-Foundation/prismpm/commit/af2b565ba7ba21ed7452b88d3996d80836b4bbb7))
* **ide:** the workbench opens in the Hologram theme, with code as Dark+ colours it ([4f608ca](https://github.com/UOR-Foundation/prismpm/commit/4f608ca3b7dabd7f884bdd0ed899407e6a058c2b))
* **prism-code:** a build's unproved theorem says where the model states it and what to try ([e5353a4](https://github.com/UOR-Foundation/prismpm/commit/e5353a4aa634dc2c3615ba4e9291f504ca8cd106))
* **prism-code:** a built holo carries its proof record, and verify proves it again from the holo alone ([cfdfac2](https://github.com/UOR-Foundation/prismpm/commit/cfdfac22cf5fb0d2525c63295573a0452aa21d7e))
* **prism-code:** a built holo carries its proof record, and verify proves it again from the holo alone ([8a0af98](https://github.com/UOR-Foundation/prismpm/commit/8a0af9854a60ad74c2ac8ec3c5807e5419527c06))
* **prism-code:** a rule app and its judge are addressed by BLAKE3 ([03bc955](https://github.com/UOR-Foundation/prismpm/commit/03bc955993bb6bf07ac1426e9fe1478b92241af1))
* **prism-code:** a rule app and its judge are addressed by BLAKE3, as every other app is ([716b67f](https://github.com/UOR-Foundation/prismpm/commit/716b67ff284383de6cc105905741f43ac3190f4d))
* **prism-code:** build names the app's own holospace ([a271ebb](https://github.com/UOR-Foundation/prismpm/commit/a271ebb4b8a0fb6e4f7a1ea02841347b25f8cbf5))
* **prism-code:** build names the app's own holospace ([0809296](https://github.com/UOR-Foundation/prismpm/commit/0809296c2c11049221268c9f79f6c4aa970bf8c9))
* **prism-code:** every recent build of the IDE's site is kept by label ([759d8ae](https://github.com/UOR-Foundation/prismpm/commit/759d8ae352a0779d1aa58e6fc97ac18f45e30ca2))
* **prism-code:** every recent build of the IDE's site is kept by label ([bd8905a](https://github.com/UOR-Foundation/prismpm/commit/bd8905a5bbc0a71c9174e1ec42662b2c47e6a3cc))
* **prism-code:** init gives a project an ID of its own, which names its holospace ([96161fc](https://github.com/UOR-Foundation/prismpm/commit/96161fc604e4bb0f50105fc838ba27b585f38164))
* **prism-code:** init gives a project an ID of its own, which names its holospace and which no build reads ([b9ba685](https://github.com/UOR-Foundation/prismpm/commit/b9ba685f1b72943bda172eff23add34671714d8c))
* **prism-code:** lock writes lexlean.lock again after the project changes, and LexLean checks it first ([1d2a676](https://github.com/UOR-Foundation/prismpm/commit/1d2a6768ee0eb747b29b493ba3a2f275a6c1d5a0))
* **prism-code:** run builds and runs a project, and a rejected proof says where and what to try ([f6c8c4b](https://github.com/UOR-Foundation/prismpm/commit/f6c8c4bdb195dc5107aa7107158270b3cc657a7b))
* **prism-code:** run proves a holo again before it starts, when the holo carries its proof record ([d3ceeb1](https://github.com/UOR-Foundation/prismpm/commit/d3ceeb194d7175d3e33152407aa58088e772d348))
* **prism-code:** run what was proved, re-checked by whoever runs it ([6ff7257](https://github.com/UOR-Foundation/prismpm/commit/6ff72575f9f6921999380a9c6bf78c3ec60f7990))
* **prism-code:** the Hologram brand for every app's built-in page ([b502f50](https://github.com/UOR-Foundation/prismpm/commit/b502f50d7941c5c4d727b175fc53fa6da117678d))
* **prism-code:** the Hologram brand for every app's built-in page ([38c022b](https://github.com/UOR-Foundation/prismpm/commit/38c022b4193f09794c897f49070e49540df28d57))
* **prism-code:** the kernel's binding names its three files by BLAKE3 too, and Node admits them so ([83ff975](https://github.com/UOR-Foundation/prismpm/commit/83ff975cf11bf073d9442a0d6ba9e85b9a7d3245))
* **prism-code:** the model kernel's files by address are in a module a page can load ([0fd8503](https://github.com/UOR-Foundation/prismpm/commit/0fd8503d3ed17fede45b96c7d7f580d354e809cf))
* **prism-code:** the model kernel's pins are in a module a page can load ([6a6e496](https://github.com/UOR-Foundation/prismpm/commit/6a6e4965e84a0145ada93242ce2988e986d4cc2e))

### Breaking Changes

None.

### Bugs Fixed

* **holo:** the sources set includes the Lake workspace; sources are checked apart from the provenance ([bafbdb2](https://github.com/UOR-Foundation/prismpm/commit/bafbdb26066b01df26117f833d169b359dbacae1))
* **ide:** name a checked model by its BLAKE3 label ([d796d45](https://github.com/UOR-Foundation/prismpm/commit/d796d45fb60c77b2045e91091910290fc45f9f92))
* **ide:** no rule-app probe for a holo app; live builds do not wait on the host ([a328f9b](https://github.com/UOR-Foundation/prismpm/commit/a328f9bf62e5a7d4057d738359714b08a9dfd03b))
* **ide:** no rule-app probe for a holo app; live builds do not wait on the host ([b92495b](https://github.com/UOR-Foundation/prismpm/commit/b92495b8307c93d4ae0e1b63ba3be9c6ca8c3907))
* **ide:** pin the Holospace library at 53bd854, which opens holos that carry a proof record ([ab0d329](https://github.com/UOR-Foundation/prismpm/commit/ab0d329efb29d6e1a278ae2fe037779a80825ca2))
* **ide:** pin the Holospace library at 53bd854, which opens holos that carry a proof record ([12ba837](https://github.com/UOR-Foundation/prismpm/commit/12ba83788a5925f7568fe1abc47b2e8fa1534675))
* **ide:** show BLAKE3 labels only ([ed35c4e](https://github.com/UOR-Foundation/prismpm/commit/ed35c4e12ba3e54ec86ca854eed7bb6ec77c8e3f))
* **ide:** show BLAKE3 labels only ([97d7cd0](https://github.com/UOR-Foundation/prismpm/commit/97d7cd0735d3da0300ba413febc75074af75d46d))
* **ide:** the published template app has one name, so one label ([5aa650b](https://github.com/UOR-Foundation/prismpm/commit/5aa650bc7cb1b40f762c98c7a733e43113ddddb2))
* **ide:** the published template app has one name, so one label ([d04032f](https://github.com/UOR-Foundation/prismpm/commit/d04032f71e3c3f001e2cff8e9806276d3463bcdc))
* **ide:** with a folder, take nothing else from the link ([cc9ce04](https://github.com/UOR-Foundation/prismpm/commit/cc9ce04925bbca609dcdcd4a51301a39355fb3cd))
* **prism-code:** a build does not carry prism.toml, so one model has one address ([b92b1c8](https://github.com/UOR-Foundation/prismpm/commit/b92b1c8df639f64e2f4acc447a9c2a31aec02ec6))
* **prism-code:** a build does not carry prism.toml, so one model has one address ([d184a66](https://github.com/UOR-Foundation/prismpm/commit/d184a66527990a5584aeb79bc543c101e296ad53))
* **prism-code:** a LexLean run that traps in WebKit is run again ([6d2e67a](https://github.com/UOR-Foundation/prismpm/commit/6d2e67a024edc9bbd9e1790d8631f1824cef78f6))
* **prism-code:** a LexLean run that traps in WebKit is run again ([d7f86a2](https://github.com/UOR-Foundation/prismpm/commit/d7f86a25b2ca8a840825373c27be6dae69366960))
* **prism-code:** a LexLean trap is no verdict either way, and a retry is logged ([e41216e](https://github.com/UOR-Foundation/prismpm/commit/e41216e909a38b4b8e37b8b35e98109336b37454))
* **prism-code:** an app started from init builds under its own module names, and init's next steps name its version ([b0624ab](https://github.com/UOR-Foundation/prismpm/commit/b0624abd1a5e205515e10af525dac0cec735f945))
* **prism-code:** an engine trap says it is no verdict on the model ([4b75497](https://github.com/UOR-Foundation/prismpm/commit/4b75497ea03e8f8755dda7396173bce1b05537ee))
* **prism-code:** under a host the model opens from the app's holospace, with nothing fetched ([d909604](https://github.com/UOR-Foundation/prismpm/commit/d909604d75d6c99fb8545fce80b8c852fc2dbff5))
* **prism-code:** under a host the model opens from the app's holospace, with nothing fetched ([644f9a9](https://github.com/UOR-Foundation/prismpm/commit/644f9a9cc50f61aec59f2b6d84342b91da593006))
* **verify:** a holo whose statements are all unsigned is judged without them, by the verifier itself ([c0a4409](https://github.com/UOR-Foundation/prismpm/commit/c0a44096fd2513fea2e7ede4ef2ccc6b896b4505))

### Other Changes

* **ide:** keep the IDE build 0334e61b by label ([611de0a](https://github.com/UOR-Foundation/prismpm/commit/611de0a16917a66e5c51dd56b14e30a38e2c012f))
* **ide:** keep the IDE build 0334e61b by label ([daef15c](https://github.com/UOR-Foundation/prismpm/commit/daef15cf7c0de75eb9a8cfd723ca890e1db508ff))
* **ide:** keep the theme's generated and licence files byte for byte ([b658ba8](https://github.com/UOR-Foundation/prismpm/commit/b658ba8a771bd748ecb91417ed42275a40a82ed4))
* **ide:** open a kept page without waiting on the site ([5986e0c](https://github.com/UOR-Foundation/prismpm/commit/5986e0c2450bf44b1b43c74d5b752dc9a409fb3e))
* **ide:** open a kept page without waiting; name a model by its BLAKE3 label ([77a3f4f](https://github.com/UOR-Foundation/prismpm/commit/77a3f4f58bc7c620f74abe978e1ebca4446afa1c))
* **ide:** pin the Holospace library at 37af731 ([229a25b](https://github.com/UOR-Foundation/prismpm/commit/229a25bb04e5796f975a6126344ed852ab829e96))
* **ide:** pin the Holospace library at 37af731 ([6419fda](https://github.com/UOR-Foundation/prismpm/commit/6419fdaed9a44edb47de8f6aaefe55c2ed6bd3c4))
* **ide:** pin the Holospace library at 563c4c6, with its session worker ([a5e3f07](https://github.com/UOR-Foundation/prismpm/commit/a5e3f0720214544ddb8a3a5996e209d05b9846b1))
* **ide:** pin the Holospace library at 563c4c6, with its session worker ([a45f4e3](https://github.com/UOR-Foundation/prismpm/commit/a45f4e3bae30b16313ed31190ac36c671775b6cc))
* **ide:** say what the prove worker still names by SHA-256 ([f833f27](https://github.com/UOR-Foundation/prismpm/commit/f833f27c6e453f25462291a7a50dddd39692bc1a))
* **prism-code:** an app started from init is addressed by the BLAKE3 kappa-label of its holo's bytes ([4286c12](https://github.com/UOR-Foundation/prismpm/commit/4286c12c2db92498c895061812df3300496848ad))
* **prism-code:** one entry point, npx prism-code@latest init ([92d5b6c](https://github.com/UOR-Foundation/prismpm/commit/92d5b6c3a77eb0643bd074fab3d1c99dff72a64f))
* **prism-code:** one entry point, npx prism-code@latest init, on every page a user starts from ([64d9e0b](https://github.com/UOR-Foundation/prismpm/commit/64d9e0b1494b83745f51dac50d15a9220b16ccf9))
* **prism-code:** the guide says what init does: one canonical template, no --template, then run and lock ([5d6d874](https://github.com/UOR-Foundation/prismpm/commit/5d6d87489d5146e83db0f0056b033c1723df3fb5))
* **prism-code:** the IDE's README names the holo the build writes now ([d32eeec](https://github.com/UOR-Foundation/prismpm/commit/d32eeec6a54b7ec1006c5f70ef4d06bf40a2b054))

## [0.11.0](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.10.5...prism-code-v0.11.0) (2026-11-23)

### Features Added

* **holo:** builds write a holo v6, sealed and named by BLAKE3 (ADR-018 step 5) ([a6f12a5](https://github.com/UOR-Foundation/prismpm/commit/a6f12a5806bd6a4d7a931dbc3d8dccdd68309eff))
* **holo:** builds write a holo v6, sealed and named by BLAKE3 (ADR-018 step 5) ([a839904](https://github.com/UOR-Foundation/prismpm/commit/a839904bc2ee53f11a0030461cc69d9419233c22))
* **prism-code:** a page can make the package's push ([5e21468](https://github.com/UOR-Foundation/prismpm/commit/5e2146863b7a29dd787c8383fdc97acc1bdd91b2))
* **prism-code:** a page can make the package's push ([1912371](https://github.com/UOR-Foundation/prismpm/commit/1912371f9b151936ba2d2ca5ec8ab967650b5ac7))
* **prism-code:** a proof names theorems as Module.theorem, and a build hands on its replayed vectors ([59d0b48](https://github.com/UOR-Foundation/prismpm/commit/59d0b48fec5fc2afa4e813d58966058bfce4bcad))
* **prism-code:** a proof names theorems as Module.theorem, and a build hands on its replayed vectors ([df2b583](https://github.com/UOR-Foundation/prismpm/commit/df2b583a163d2ab8f4854eda90d88326f3dcf365))
* **prism-code:** an app opened from its link is edited in its own holospace ([2c899a8](https://github.com/UOR-Foundation/prismpm/commit/2c899a897ecc23652ffb5c1cb7a9d874192fb05d))
* **prism-code:** an app opened from its link is edited in its own holospace ([f1316ac](https://github.com/UOR-Foundation/prismpm/commit/f1316acd567185772c87c76cd33875ddada4dd3e))
* **prism-code:** an extension is installed from Open VSX by its content label ([9dfb4be](https://github.com/UOR-Foundation/prismpm/commit/9dfb4bea6c975282541529f7f78accd2c337f6c5))
* **prism-code:** an extension's call is answered by Holospace's gate ([2936738](https://github.com/UOR-Foundation/prismpm/commit/29367382d095874fd77e4324db0ee5a690f0144c))
* **prism-code:** an extension's call is answered by Holospace's gate ([978cb36](https://github.com/UOR-Foundation/prismpm/commit/978cb364c0533e670d85810641727319a152ce0d))
* **prism-code:** check recomputes an authority's committed artifact ([1fd03b3](https://github.com/UOR-Foundation/prismpm/commit/1fd03b3764832f9ae051f0f67b55dad41f0088ce))
* **prism-code:** check recomputes an authority's committed artifact ([66513fe](https://github.com/UOR-Foundation/prismpm/commit/66513fe781cdf5fd329191a598bcef068b165d6f))
* **prism-code:** check runs the template contract's ratchet, and inspect reads a holo built in process ([12db538](https://github.com/UOR-Foundation/prismpm/commit/12db5381c1140ea1180ec4eebb5b60449222b9ac))
* **prism-code:** every app starts from the canonical template, and check holds it to contract 2 ([8e47c2e](https://github.com/UOR-Foundation/prismpm/commit/8e47c2e351255b3c410fe81b8c4cae3b9862c1d2))
* **prism-code:** init is the one command; registries and docs follow ([7b74d93](https://github.com/UOR-Foundation/prismpm/commit/7b74d938fe1836aec74e7f5db5d7d553795a0edd))
* **prism-code:** manifest --json prints a prism/report/1 report ([49d37a7](https://github.com/UOR-Foundation/prismpm/commit/49d37a777acb87a0e58d4eda18e8688bc44d38c3))
* **prism-code:** manifest --json prints a prism/report/1 report ([d748a4a](https://github.com/UOR-Foundation/prismpm/commit/d748a4a0092065d8b8d954568c55e8f4999fbac4))
* **prism-code:** the audit view proves a holo app's model in the tab ([e87dace](https://github.com/UOR-Foundation/prismpm/commit/e87dace6b54f879d5a1507eedafb5f785d129b39))
* **prism-code:** the audit view proves a holo app's model in the tab ([941e9e3](https://github.com/UOR-Foundation/prismpm/commit/941e9e39e3f0a6b9d0195999b5a6fb38c5b49640))
* **prism-code:** the IDE is named by one BLAKE3 label ([0289754](https://github.com/UOR-Foundation/prismpm/commit/0289754b9a6fbf305b491ba75af6449ece6d7f3a))
* **prism-code:** the IDE is named by one BLAKE3 label ([0469193](https://github.com/UOR-Foundation/prismpm/commit/046919370e2f87fc755b0b288f534703639af0c3))
* **prism-code:** the IDE pins Holospace's library with a holospace per app ([705bcf0](https://github.com/UOR-Foundation/prismpm/commit/705bcf0111cfa13d698dd1bca03b48e4ef827cb2))
* **prism-code:** the IDE's listing says what the workbench loads first ([04a75e1](https://github.com/UOR-Foundation/prismpm/commit/04a75e1e62167405e9c5b7385aace6cf21163b36))
* **prism-code:** the Prism terminal runs scripts, loops, functions and $( … ), each command still judged by its proved tables ([65819f1](https://github.com/UOR-Foundation/prismpm/commit/65819f12ec3e1ef600d77182f4e81368b5b59c3b))
* **prism-code:** the published IDE offers the three starters to open ([9c5af01](https://github.com/UOR-Foundation/prismpm/commit/9c5af0139313023b3b1d471486bd2103096d20b9))
* **prism-code:** the published IDE offers the three starters to open ([1026e27](https://github.com/UOR-Foundation/prismpm/commit/1026e271af65fdb2e2d1b443b96958c0a8b5ae16))
* **prism-code:** the published IDE starts an app from the one template ([3b4961d](https://github.com/UOR-Foundation/prismpm/commit/3b4961d15dfea9382deb48918d4e33f598bdd121))
* **prism-code:** the published IDE starts an app from the one template ([7ea5962](https://github.com/UOR-Foundation/prismpm/commit/7ea59621fc26554edca6d814c8ca6f1f6162ebbd))
* **prism-code:** the run panel shows the app's own page ([8d6c328](https://github.com/UOR-Foundation/prismpm/commit/8d6c3284803e1abafded801b66f9fce38f3ba20f))
* **prism-code:** the run panel shows the app's own page ([5259996](https://github.com/UOR-Foundation/prismpm/commit/525999663798462128d5c19fda5c45f988cf432f))
* **prism-code:** the site publishes the template as a built app ([c9de502](https://github.com/UOR-Foundation/prismpm/commit/c9de5028eafe384e1884cca8fffe93c0436eee93))
* **prism-code:** the workbench builds a model into a holo in the tab ([b6c3b82](https://github.com/UOR-Foundation/prismpm/commit/b6c3b82f36f020f3c6ce76cb6635021fff0589f9))
* **prism-code:** the workbench opens a workspace kept in Holospace's store ([7c0ebef](https://github.com/UOR-Foundation/prismpm/commit/7c0ebef3e0847d4a3212fbed0a95055f84773f01))
* **prism-code:** the workbench opens in Dark+ ([313ee37](https://github.com/UOR-Foundation/prismpm/commit/313ee370df6fa28bfe61d622a525991dedd212b9))
* **prism-code:** the workbench opens in Dark+ ([7692ae3](https://github.com/UOR-Foundation/prismpm/commit/7692ae38ad211db3ecda9d28777fe267a4491efd))
* **prism-code:** the workbench pulls a holo from a registry and judges it ([e8aa698](https://github.com/UOR-Foundation/prismpm/commit/e8aa69807ab79e11c483b1a188ed470b609a7602))
* **prism-code:** the workbench pulls a holo from a registry and judges it ([f661963](https://github.com/UOR-Foundation/prismpm/commit/f661963c789547b72669199acfa04a5342cfdb95))
* **prism-code:** the workbench pushes a built holo through the package's push ([8317c88](https://github.com/UOR-Foundation/prismpm/commit/8317c88f8e4d3a20d56297f30dbdfc4638979575))
* **prism-code:** the workbench pushes a built holo through the package's push ([016d87b](https://github.com/UOR-Foundation/prismpm/commit/016d87b70a8417bb8ef4272c8e98a404812249c2))
* **prism-code:** the workbench runs inside an app's holospace ([e4d0013](https://github.com/UOR-Foundation/prismpm/commit/e4d00131b0eca1ec9208d76f007994b04da75602))
* **prism-code:** the workbench runs inside an app's holospace ([1c4dc3e](https://github.com/UOR-Foundation/prismpm/commit/1c4dc3eb733bbb5abbcb2ed6b5eab340edbcc088))
* **prism-code:** the workbench runs the holo it built, and opens a workspace kept in Holospace's store ([8aa353d](https://github.com/UOR-Foundation/prismpm/commit/8aa353dfaafc6978c74e329bbed79efead3d84a1))
* **prism-code:** the workbench says which guarantees stand after an edit ([81e4607](https://github.com/UOR-Foundation/prismpm/commit/81e46074e95a94c6af3ac90ddad91a8ef1a16bfe))
* **prism-code:** the workbench says which guarantees stand, and does not wait on a holospace for ever ([60bf6fe](https://github.com/UOR-Foundation/prismpm/commit/60bf6fe3a8abe5855d4cd840c0d6937d6d897309))
* **prism-code:** under a host the model's address is the one handed over ([12d0d4e](https://github.com/UOR-Foundation/prismpm/commit/12d0d4e98c30097038a04713a5dc374a93a7f96e))
* **prism-code:** vectors --json prints the report with a row for each vector ([a5d466f](https://github.com/UOR-Foundation/prismpm/commit/a5d466f92205e319807abb9c3ba318deaa443623))
* **prismpm:** Rust reads, verifies and upgrades to a holo v6; v6 in the live OCI run (ADR-018) ([ee71335](https://github.com/UOR-Foundation/prismpm/commit/ee7133541db34739f1398992660c091018d7438f))

### Breaking Changes

* **prism-code:** every app starts from the canonical template, and check holds it to contract 2

### Bugs Fixed

* **holo:** a holo v6 keeps its basis, the SDK image's OCI digest ([009ab07](https://github.com/UOR-Foundation/prismpm/commit/009ab07e7a86ecff21520f857036e00c60d9c095))
* **kernel-path:** prove simplify theorems on the axioms they declare, and in a browser worker ([040ee81](https://github.com/UOR-Foundation/prismpm/commit/040ee81ff3bcdd71a056732fbee42322ee1ed40d))
* **kernel-path:** prove simplify theorems on the axioms they declare, and in a browser worker ([5bf58d9](https://github.com/UOR-Foundation/prismpm/commit/5bf58d9e512b10b4351be7d900517b4f7598e4a1))
* **prism-code:** an artifact reached through a linked folder must stay inside the repository ([5a0915b](https://github.com/UOR-Foundation/prismpm/commit/5a0915ba334b65a44ca206afd86597ecf9cc795e))
* **prism-code:** build writes CONFORMANCE.md, check only compares; CRLF drift is named ([a4107d9](https://github.com/UOR-Foundation/prismpm/commit/a4107d95a1fc40ffb3f7ee0850984cc573b719c0))
* **prism-code:** CI follows the standalone build ([4a5d09e](https://github.com/UOR-Foundation/prismpm/commit/4a5d09e8369bad3f1abc31b2e4ab89e4ade486af))
* **prism-code:** dev finds the holo its own build wrote, and dev end to end measures that build ([ed1b6f7](https://github.com/UOR-Foundation/prismpm/commit/ed1b6f74129ab1607823e31bbff52f3cdd925627))
* **prism-code:** generate writes a client for a holo this package built ([b618514](https://github.com/UOR-Foundation/prismpm/commit/b6185148f3bda2c2f830c98555826b64a07ed915))
* **prism-code:** generate writes a client for a holo this package built ([3b34d0f](https://github.com/UOR-Foundation/prismpm/commit/3b34d0f8609f9db4a454101822e38aa4ddfb168f))
* **prism-code:** inspect prints only the digests it has for a holo v5 or later ([7b9f437](https://github.com/UOR-Foundation/prismpm/commit/7b9f4373530c09989ce2173a2e6f752176049acd))
* **prism-code:** inspect's table prints a dash where a holo v5 or later has no value ([7ff852b](https://github.com/UOR-Foundation/prismpm/commit/7ff852b92f3ca35c18a328a856e6567d1050ea69))
* **prism-code:** offline, a file the site does not have is a 404, and a fresh fetch falls back ([964a66c](https://github.com/UOR-Foundation/prismpm/commit/964a66c8754e4524086b50648f43914b81d1d820))
* **prism-code:** offline, a missing file is a 404 and a fresh fetch falls back ([6b8610e](https://github.com/UOR-Foundation/prismpm/commit/6b8610e227722a3442398d25e4d7f7e659e7abb2))
* **prism-code:** review nits; the template bundle leaves .github out ([e28f027](https://github.com/UOR-Foundation/prismpm/commit/e28f027a75f273f37cf9e86361de115c33a1c3f8))
* **prism-code:** the IDE pins Holospace's library with the one-writing-tab fixes ([19171bc](https://github.com/UOR-Foundation/prismpm/commit/19171bc202b6686ddbeb6c40b61be3b55ee3d2c8))
* **prism-code:** the IDE pins Holospace's library with the one-writing-tab fixes ([e450741](https://github.com/UOR-Foundation/prismpm/commit/e4507418241e47645f042d6a4a4e04eb2976a148))
* **prism-code:** the IDE pins the Holospace library as republished at 43d09b4 ([c85b52a](https://github.com/UOR-Foundation/prismpm/commit/c85b52aa69fc524f0013f499caa9d0c824c630b3))
* **prism-code:** the IDE pins the Holospace library as republished at bb4232c ([2c7cbad](https://github.com/UOR-Foundation/prismpm/commit/2c7cbad0d1c9e9ac57a9f0a4ef0b13a85d7fcceb))
* **prism-code:** the IDE pins the Holospace library as republished at bb4232c ([8cb88e2](https://github.com/UOR-Foundation/prismpm/commit/8cb88e2d6577fe9ac10e49fed0318c7e085bdeb3))
* **prism-code:** the IDE site takes Holospace's library from a release ([231da12](https://github.com/UOR-Foundation/prismpm/commit/231da12d07a7bcf29d1961bbedd7855af6ce203b))
* **prism-code:** the IDE site takes Holospace's library from a release ([005cc5c](https://github.com/UOR-Foundation/prismpm/commit/005cc5c632a5e11b4cdf4eb1e028884bfe4ba813))
* **prism-code:** the IDE's site builder reads a pinned file where it is kept ([3653ae2](https://github.com/UOR-Foundation/prismpm/commit/3653ae2b60c7d7c45a7a76266c64f39cdc6e370d))

### Other Changes

* **prism-code:** a 1 KiB package allowance for the v6 basis rule ([3799563](https://github.com/UOR-Foundation/prismpm/commit/3799563ed0849ddf055db594490299714203dba3))
* **prism-code:** a notice for the files shipped under wasm/pinned ([491e6f8](https://github.com/UOR-Foundation/prismpm/commit/491e6f8ac7af2ffd7d0853d7950cf95a11bd2032))
* **prism-code:** a notice for the files shipped under wasm/pinned ([8e0419c](https://github.com/UOR-Foundation/prismpm/commit/8e0419cd10987b089183d91e6429b97ccae3300c))
* **prism-code:** a planted R6 defect, a lock that is not the project's, is refused by check ([917d22a](https://github.com/UOR-Foundation/prismpm/commit/917d22a00a03149b3fac9dc3852714b78e30afef))
* **prism-code:** bundle the template at 1169406, whose authorities header names prism-code check ([1031e4b](https://github.com/UOR-Foundation/prismpm/commit/1031e4bc3e8c63558226b7a2175389e1714811a5))
* **prism-code:** rebundle the template for build-written CONFORMANCE.md; [#826](https://github.com/UOR-Foundation/prismpm/issues/826)'s test starts from its fixture ([b9c6737](https://github.com/UOR-Foundation/prismpm/commit/b9c673704efd2452ba337f6226f08fdf75cdb42d))
* **prism-code:** the canonical-path and familiarity tests start from the template; developer-surface regenerated ([3662e6b](https://github.com/UOR-Foundation/prismpm/commit/3662e6bcd58cf2c01d3562abde0539853e4ea9cd))
* **prism-code:** the guide, the stability table and CI follow the one command ([ca3ab06](https://github.com/UOR-Foundation/prismpm/commit/ca3ab066ccaa7cb59776096e6baa052b2ac0b763))
* **prism-code:** the IDE names the package's build, not a removed tool ([30a7f5f](https://github.com/UOR-Foundation/prismpm/commit/30a7f5f0785a066cd5241e3bf33cab2b93beeac3))
* **prism-code:** the IDE names the package's build, not a removed tool ([8eb8a81](https://github.com/UOR-Foundation/prismpm/commit/8eb8a810c880e2b2fc531f58fd86631de918fb5b))
* **prism-code:** the push core's test holds to what its header says ([28f69bf](https://github.com/UOR-Foundation/prismpm/commit/28f69bfc3d30271f7756e40a09559a899cc8ddc4))
* **prism-code:** the verify namespace's second half may reach outgoing.mjs ([c589f63](https://github.com/UOR-Foundation/prismpm/commit/c589f636d7f9dd6b5854408928db623acd9def91))
* **prism-code:** the word docker leaves what ships, outside the registry code ([ad29e87](https://github.com/UOR-Foundation/prismpm/commit/ad29e8711f44d16edc77f822a696b1b2e9939f07))
* **prism-code:** the workbench answers an edit in a frame or two, and is half the size ([c9ebc59](https://github.com/UOR-Foundation/prismpm/commit/c9ebc59920afd412bb6a635455001dee6790ce89))
* **prism-code:** the workbench answers an edit in a frame or two, and is half the size ([65fd0a5](https://github.com/UOR-Foundation/prismpm/commit/65fd0a56946f4f62e2761a4269bbbec19a5689d4))
* **prismpm:** the Rust runtime verifies a holo v6; v6 cases in the live OCI run ([d37f0b5](https://github.com/UOR-Foundation/prismpm/commit/d37f0b583f3687301bf62246e49c7cbd2de62e32))

## [0.10.5](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.10.4...prism-code-v0.10.5) (2026-11-22)

### Features Added

* **holo:** a holo v6 is read, verified, signed, pushed and pulled (ADR-018) ([ce0b6fd](https://github.com/UOR-Foundation/prismpm/commit/ce0b6fdf4d039fd3d8e60a020cc3a222ad7d22b8))
* **prism-code:** a holo v6 is read, signed, pushed and pulled (ADR-018) ([0991afe](https://github.com/UOR-Foundation/prismpm/commit/0991afe1b5e2ee419a2154cbce883780cb54b1a5))
* **prism-code:** check, prove and build a text application in a browser worker, by the code Node runs ([13a5042](https://github.com/UOR-Foundation/prismpm/commit/13a50426228c5a869702a2c6627e48c7b2966d46))
* **prism-code:** the browser store keeps bytes under their BLAKE3 label ([a5d4b6e](https://github.com/UOR-Foundation/prismpm/commit/a5d4b6ec90008e76c434a1620c1ea7e136ea687b))
* **prism-code:** the workbench proves a model's own theorems in the tab ([b732b39](https://github.com/UOR-Foundation/prismpm/commit/b732b39ffbfd33d735399a48a3e26c4bb730a7e3))
* **prism-code:** the workbench proves a model's own theorems in the tab ([a183095](https://github.com/UOR-Foundation/prismpm/commit/a183095e897d277488f2862f45d616ceadc36797))

### Breaking Changes

None.

### Other Changes

* **conformance:** a holo v6 opens, gets the v5 verdict, and fails a broken BLAKE3 seal ([9024cb4](https://github.com/UOR-Foundation/prismpm/commit/9024cb42b74140319e1e9d74d401ad8703d518a5))
* **prism-code:** the IDE's workers run LexLean and open the kernel through the package's own modules ([5c34c01](https://github.com/UOR-Foundation/prismpm/commit/5c34c011382ef33cf4f4e1d3f092ef40996adb69))
* **prism-code:** the starters prove in the tab; how a model's own theorems are judged ([e1f79f0](https://github.com/UOR-Foundation/prismpm/commit/e1f79f0d6a176b229d078aadb57d09cf164ec8c5))

## [0.10.4](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.10.3...prism-code-v0.10.4) (2026-11-21)

### Features Added

* **holo:** ADR-018 and the v6 container, sealed and addressed by BLAKE3 ([9d18bf8](https://github.com/UOR-Foundation/prismpm/commit/9d18bf8242ba2955ba0bb4fad0e7eb64d4100c8c))
* **holo:** ADR-018 and the v6 container, sealed and addressed by BLAKE3 ([9ea58df](https://github.com/UOR-Foundation/prismpm/commit/9ea58df8065b679cc4a269cef9403a3e91678c91))
* **prism-code:** a built holo app is published with its model beside it ([9fe637a](https://github.com/UOR-Foundation/prismpm/commit/9fe637a05dab3a9648be477a825d46590970a327))
* **prism-code:** a reference evaluator that runs a model's semantic snapshot as it stands ([17d07c1](https://github.com/UOR-Foundation/prismpm/commit/17d07c10049b36f64a67b1a999601f2646cf42a8))
* **prism-code:** build a decision or stateful app's holo with nothing compiled ([d68ef81](https://github.com/UOR-Foundation/prismpm/commit/d68ef81a820f8dac295735677a15270b3609edc6))
* **prism-code:** build every text application's holo with nothing compiled (DK-50) ([681ac7e](https://github.com/UOR-Foundation/prismpm/commit/681ac7e50b1ec33874257fedd67c7739da6748b7))
* **prism-code:** publish-model writes a holo app's model beside its page ([b65e3e8](https://github.com/UOR-Foundation/prismpm/commit/b65e3e86b8fd7df2e80391e1ccb3eeda5d75d109))
* **prism-code:** publish-model writes a holo app's model beside its page ([61535ec](https://github.com/UOR-Foundation/prismpm/commit/61535ecea26deff3a437fde4798803dd7a157c9c))
* **prism-code:** push and pull carry a built holo, named by its BLAKE3 label ([4d98ea3](https://github.com/UOR-Foundation/prismpm/commit/4d98ea39bfccdce03a3105da15a3755af34976f6))
* **prism-code:** the edit pages say whether a model is the one its holo app was built from ([f9a5be4](https://github.com/UOR-Foundation/prismpm/commit/f9a5be428f369aaf213180a039e8ca724065b2cd))
* **prism-code:** the edit pages say whether a model is the one its holo app was built from ([161ec8a](https://github.com/UOR-Foundation/prismpm/commit/161ec8aeb3b2b0783d82a1c8f88a4c62adcdda58))
* **prism-code:** the evaluator guest runs every primitive the reference evaluator runs ([4532613](https://github.com/UOR-Foundation/prismpm/commit/4532613672103869e2a7ee3cc9a485bd34a31a2c))
* **prism-code:** the no-toolchain holo build is a stated capability, DK-50 ([91e3f58](https://github.com/UOR-Foundation/prismpm/commit/91e3f581470a5a81d215b94c31e0501a46a24a24))
* **prism-code:** the Prism IDE's site works offline, every file served by its BLAKE3 label ([e61efc4](https://github.com/UOR-Foundation/prismpm/commit/e61efc4ecf5f2cd1bca0716485a336143fcbb529))
* **prism-code:** the Prism IDE's site works offline, every file served by its BLAKE3 label ([76e970a](https://github.com/UOR-Foundation/prismpm/commit/76e970ad91c8d620551511c657b289bf0950a9c2))
* **prism-code:** the Prism terminal gains pipes, redirection, variables and 23 more commands, six of which change the model ([6d31931](https://github.com/UOR-Foundation/prismpm/commit/6d31931ab92730edb886f6bcaa56ad4eae8811f5))
* **prism-code:** the Prism terminal gains pipes, redirection, variables and 23 more commands, six of which change the model ([3e2bbad](https://github.com/UOR-Foundation/prismpm/commit/3e2bbad42f36947ba3e6129b75a35e9475814b11))
* **prism-code:** the workbench opens a model by its BLAKE3 label from a kappa-registry ([35cbd60](https://github.com/UOR-Foundation/prismpm/commit/35cbd6093bfef68607be0073925e826d03ffde79))
* **prism-code:** the workbench opens a model by its BLAKE3 label from a kappa-registry ([f5e83ad](https://github.com/UOR-Foundation/prismpm/commit/f5e83ad625ce832830bcfa1fd5689c1838b1d770))

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** the workbench's terminal panel no longer calls the Prism command line pwsh ([967a95e](https://github.com/UOR-Foundation/prismpm/commit/967a95ea28e9d954d352ac412ccf0f66fa9e109f))
* **prism-code:** the workbench's terminal panel no longer calls the Prism command line pwsh ([3d01ce1](https://github.com/UOR-Foundation/prismpm/commit/3d01ce17681e9562589171394cd972fb1123b93f))

### Other Changes

* **prism-code:** a 3 KiB package allowance for the holo v6 container ([277d477](https://github.com/UOR-Foundation/prismpm/commit/277d477cf1c8a2666d243a911fe48b7dd0f9fb64))
* **prism-code:** build a holo in a browser worker and compare it with Node, in three engines ([cc05d07](https://github.com/UOR-Foundation/prismpm/commit/cc05d07b29c42815d83dc7b711a33c1097f4b875))
* **prism-code:** list publish-model where the commands are listed ([03fd1c0](https://github.com/UOR-Foundation/prismpm/commit/03fd1c0de7a367db783de78a753da20e68fbc3e5))
* **prism-code:** phase 2d met against kappa-registry itself; what phase 2e needs ([54b1fb1](https://github.com/UOR-Foundation/prismpm/commit/54b1fb12f6a425b96b387536c071490842e4bed0))
* **prism-code:** phase 2d met against kappa-registry itself; what phase 2e needs ([cbeb903](https://github.com/UOR-Foundation/prismpm/commit/cbeb90395fae9ced8a9d8fb5df0fdfb924f19dba))
* **prism-code:** publish-model writes the record model-site.mjs defines ([f536171](https://github.com/UOR-Foundation/prismpm/commit/f536171289fbaaf01d9f35ead6ff76729712537b))

## [0.10.3](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.10.2...prism-code-v0.10.3) (2026-11-21)

### Features Added

* **prism-code:** a rule app's page carries its model, and the audit page opens it in the editor ([8e111ae](https://github.com/UOR-Foundation/prismpm/commit/8e111ae111180cfa3b1acfef264893bce2325cd1))
* **prism-code:** a rule app's page carries its model, and the audit page opens it in the editor ([1656a6e](https://github.com/UOR-Foundation/prismpm/commit/1656a6ee67829daf4f945590b64f21e94b76ad12))
* **prism-code:** a terminal in the Prism IDE's edit page, on xterm.js, judged by its proved tables ([6837c85](https://github.com/UOR-Foundation/prismpm/commit/6837c85aa111feac4f0110d719b126f2be8d87f5))
* **prism-code:** a terminal in the Prism IDE's edit page, on xterm.js, judged by its proved tables ([67869b4](https://github.com/UOR-Foundation/prismpm/commit/67869b4cd679f9019e32311f5650c745c98600bf))
* **prism-code:** colour LexLean models in the workbench editor ([45e9452](https://github.com/UOR-Foundation/prismpm/commit/45e94525cf36310d5bd54caab795e6a89c6cbda8))
* **prism-code:** edit a LexLean model in a browser tab, with LexLean checking and Lean's kernel proving as you type ([1d4c0dd](https://github.com/UOR-Foundation/prismpm/commit/1d4c0dd9b6801c0a9c7233b0c4cc01d6c2fe329f))
* **prism-code:** every file of a model opens in the workbench, with the Explorer and the command palette ([a2eea05](https://github.com/UOR-Foundation/prismpm/commit/a2eea05e3745856a734f1aa8cf14a5e4e0084cd4))
* **prism-code:** every file of a model opens in the workbench, with the Explorer and the command palette ([e6c414d](https://github.com/UOR-Foundation/prismpm/commit/e6c414dca23a4ae0a9b0d46473d322d8aaa8e656))
* **prism-code:** open the model editor in a named theme ([7179907](https://github.com/UOR-Foundation/prismpm/commit/7179907d58df3798b16cbe754430a201af11b662))
* **prism-code:** publish the edit page and the workbench editor on Pages ([cecfdd9](https://github.com/UOR-Foundation/prismpm/commit/cecfdd9b2bccb23c17cabe0d8a080470d2bba678))
* **prism-code:** publish the edit page and the workbench editor on Pages ([54d2415](https://github.com/UOR-Foundation/prismpm/commit/54d2415ba4b4a80d4f59666f8ce4156ad5f01f2e))
* **prism-code:** six canonical tools named like Docker, with prism_push and prism_pull by BLAKE3 address ([#764](https://github.com/UOR-Foundation/prismpm/issues/764)) ([5c142ea](https://github.com/UOR-Foundation/prismpm/commit/5c142eadd101d373fcb347c57707b051c9ea5469))
* **prism-code:** specify the Prism IDE's embedded terminal as four proved rule tables ([21c72e2](https://github.com/UOR-Foundation/prismpm/commit/21c72e29d8c930cfa6050b0cfce191a7607f0557))
* **prism-code:** specify the Prism IDE's embedded terminal as four proved rule tables ([12a216f](https://github.com/UOR-Foundation/prismpm/commit/12a216fa05cf53d19c55a70fb8b00f5abbbba061))
* **prism-code:** the edit pages say whether a model is the one its app runs ([877baa8](https://github.com/UOR-Foundation/prismpm/commit/877baa8b261e7217e2afd0f8958a1ebaa41d204c))
* **prism-code:** the edit pages say whether a model is the one its app runs ([26a78eb](https://github.com/UOR-Foundation/prismpm/commit/26a78eb9af91443cf0060a234c5c880caa6732d7))
* **prism-code:** the Prism IDE's audit view and its audit-status model, a LexLean rule table with 14 guarantees Lean's kernel accepts ([77bba8d](https://github.com/UOR-Foundation/prismpm/commit/77bba8d8f43d191fa4f871276a15d96998828e5d))
* **prism-code:** the Prism terminal in the workbench's own panel, with output kept by BLAKE3 label between visits ([3089e23](https://github.com/UOR-Foundation/prismpm/commit/3089e23792cf56e7835a59dacad26333d5aa0da7))
* **prism-code:** the workbench hands the model over as one archive, named by its BLAKE3 label ([814c173](https://github.com/UOR-Foundation/prismpm/commit/814c173f1e477aee8744847a0b65a3abc9aa42d9))
* **prism-code:** the workbench hands the model over as one archive, named by its BLAKE3 label ([db591ec](https://github.com/UOR-Foundation/prismpm/commit/db591ec9a512c0822dbe0b4b2e9888b02a88ce74))
* **prism-code:** the workbench keeps a reader's changes across a reload, named by BLAKE3 ([5800767](https://github.com/UOR-Foundation/prismpm/commit/5800767941cc29e2dc0902a6f764ec2b5d9b46b1))
* **prism-code:** the workbench keeps a reader's changes across a reload, named by BLAKE3 ([5e25ac2](https://github.com/UOR-Foundation/prismpm/commit/5e25ac2022229ae7b77e2a3b703abc8749b77e67))

### Breaking Changes

None.

### Bugs Fixed

* **lean-prover:** one refused LexLean-produced proof no longer sinks a project; prism-code proves from LexLean's declarations ([#762](https://github.com/UOR-Foundation/prismpm/issues/762)) ([5ae88fa](https://github.com/UOR-Foundation/prismpm/commit/5ae88facb207f654b182b061efcfb99478635b2a))
* **prism-code:** the IDE proving script reads the build from the session ([9ce0b8c](https://github.com/UOR-Foundation/prismpm/commit/9ce0b8cb534d724ddecf098edd64d887bca48190))
* **prism-code:** the published edit page asks for no dot-file ([a3e4e40](https://github.com/UOR-Foundation/prismpm/commit/a3e4e4094a17e6cc14e8c0a21c1107c3369d1682))
* **prism-code:** the published edit page asks for no dot-file ([dc3b7a6](https://github.com/UOR-Foundation/prismpm/commit/dc3b7a6f94835d888b0c8127cfcbe6ea96fe8d65))
* **prism-code:** the workbench no longer runs the LexLean tokenizer on the open file ([384ab64](https://github.com/UOR-Foundation/prismpm/commit/384ab6430151e98d47d4bdd9da7e27fc8c8a0b6d))

## [0.10.2](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.10.1...prism-code-v0.10.2) (2026-11-20)


### Features Added

* **lean-prover:** case analysis on an equation hypothesis ([64bb62a](https://github.com/UOR-Foundation/prismpm/commit/64bb62ad7c0203ae062066168565f2e5aef51ced))
* **lean-prover:** case analysis on an equation hypothesis ([4370034](https://github.com/UOR-Foundation/prismpm/commit/43700342135040b28623a73c40c5c7c0ccf7ca58))
* **lean-prover:** prove projects from LexLean's own kernel declarations ([8e2792e](https://github.com/UOR-Foundation/prismpm/commit/8e2792eb3037758779db05af971e166720efa329))
* **lean-prover:** prove projects from LexLean's own kernel declarations ([67ba3a1](https://github.com/UOR-Foundation/prismpm/commit/67ba3a17656fae808cfa9e6b7419591e35c977c6))
* **prism-code:** four tools named like Docker, exact fixes, and a serverless loop that works on every new app ([6b2c55a](https://github.com/UOR-Foundation/prismpm/commit/6b2c55a8ced640b01a2c1c19096086195beff0ed))
* **prism-code:** four tools named like Docker, exact fixes, and a serverless loop that works on every new app ([a47336a](https://github.com/UOR-Foundation/prismpm/commit/a47336aad9e931bae8af72b78109ea26ac199da5))
* **prism-code:** the Prism IDE's capability gate, command table and scope kernel, stated in LexLean and proved by Lean ([616421e](https://github.com/UOR-Foundation/prismpm/commit/616421eced13d0ab305fb2d8464fedf14abae9c4))
* **prism-code:** the Prism IDE's capability gate, command table and scope kernel, stated in LexLean and proved by Lean ([9d28d69](https://github.com/UOR-Foundation/prismpm/commit/9d28d695b6ad22af2dc6eb12fafbfdd39434ddf7))


### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** a kernel image that will not resume gives a fresh kernel, never a failed proof ([2e683f5](https://github.com/UOR-Foundation/prismpm/commit/2e683f58d3b73a47c4113ab1fbf0a61572306a18))
* **prism-code:** a kernel resumes from an image larger than a fresh kernel's memory ([5c6a112](https://github.com/UOR-Foundation/prismpm/commit/5c6a1123f58f404780dc66c781b447e723a6842e))
* **prism-code:** prism_build says when an app is proved but not built, and the card states invariants and axioms ([77f3a21](https://github.com/UOR-Foundation/prismpm/commit/77f3a21074fa2d69aee222aa2610b7e206ad4862))
* **prism-code:** the card teaches the rule-app format, inspect says proved and built for rule apps, and a stale server says to restart ([8e28dd6](https://github.com/UOR-Foundation/prismpm/commit/8e28dd6489105e130ad710253e8dd2e1f88896a4))
* **prism-code:** the kernel-path store is named by BLAKE3, and a set-aside kernel image says why ([8dfd5b7](https://github.com/UOR-Foundation/prismpm/commit/8dfd5b79b6eae4c3cc127d5cf414f88dc62c2e0a))
* **prism-code:** the scope kernel's sources are as lexlean fmt writes them, and its record names the attestation ([7f3a6fd](https://github.com/UOR-Foundation/prismpm/commit/7f3a6fd160b51c868f9226087269008b724f7d46))


### Other Changes

* **prism-code:** a package allowance for the hints, the card and the four tools ([471932b](https://github.com/UOR-Foundation/prismpm/commit/471932bfd80f7b583795af3c300da2fa1cadbefa))
* **prism-code:** fetch the kernel files from 67ba3a17656fae808cfa9e6b7419591e35c977c6 ([f01755a](https://github.com/UOR-Foundation/prismpm/commit/f01755a3b47f5704b02dfd5771ba201f71e2edd8))
* **prism-code:** the allowance covers the kernel image fallback too ([a929c43](https://github.com/UOR-Foundation/prismpm/commit/a929c432075b58f02199c9a7645c1f62e343b51b))

## [0.10.1](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.10.0...prism-code-v0.10.1) (2026-11-20)


### Breaking Changes

None.

### Bugs Fixed

* **lean-prover:** the kernel path proves statements that use || ([ed543db](https://github.com/UOR-Foundation/prismpm/commit/ed543dbb923e470be16523ca2b283de98eedd667))
* **lean-prover:** the kernel path proves statements that use || ([4933abd](https://github.com/UOR-Foundation/prismpm/commit/4933abd3aeada0726e5be0828145629416d3c437))

## [0.10.0](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.9.5...prism-code-v0.10.0) (2026-11-20)

### Features Added

* **holo:** format revision 2026-11-18 and the binary application profile (HO-49, HO-50) ([#728](https://github.com/UOR-Foundation/prismpm/issues/728)) ([9411067](https://github.com/UOR-Foundation/prismpm/commit/941106701450c50d8574ba1de9b5bff68d27bfe9))
* **lean-prover:** a sealed browser prover, and the kernel path, judged by Lean 4.32.2 ([e90a4d0](https://github.com/UOR-Foundation/prismpm/commit/e90a4d0ef57c19b1e0d173e94f13b846c625d8ce))
* **lean-prover:** kernel declarations from LexLean, and proofs for every proof kind ([f9eb098](https://github.com/UOR-Foundation/prismpm/commit/f9eb098a8be8149371221ea73050c5501f4546bc))
* **lean-prover:** prove every Prism app with Lean's kernel, in the tab and in prism-code ([5c6b4fa](https://github.com/UOR-Foundation/prismpm/commit/5c6b4faed715a4fa65d291d691a8f6a08aef048c))
* **lean-prover:** the WASM Lean prover in sdk/npm/lean-prover ([15e2964](https://github.com/UOR-Foundation/prismpm/commit/15e2964bf1cc35acec82073982106a5a5af48147))
* **prism-code:** an app's one source of truth is its LexLean model; prism/spec.json is removed ([#716](https://github.com/UOR-Foundation/prismpm/issues/716)) ([a8b27ab](https://github.com/UOR-Foundation/prismpm/commit/a8b27abe6e65a74d83b9a47c865031da1b5330ac))
* **prism-code:** checkpoints, the hologram:guest/core-wasm@3 world (HO-47, HO-48) ([#723](https://github.com/UOR-Foundation/prismpm/issues/723)) ([f09dc05](https://github.com/UOR-Foundation/prismpm/commit/f09dc056421931b50f68ae5ea564f39d08d284e3))
* **prism-code:** every app's theorems are proved by Lean's kernel in this process ([d11b2e2](https://github.com/UOR-Foundation/prismpm/commit/d11b2e2b1bb689cc79bf30c0532c627a5be8e3f2))
* **prism-code:** LexLean keeps its verification processes, and apps share their foundation modules ([#713](https://github.com/UOR-Foundation/prismpm/issues/713)) ([b3c1390](https://github.com/UOR-Foundation/prismpm/commit/b3c1390d924a04f7b012e0a327c55228aad4ff10))
* **prism-code:** one lean machine store, collected on setup, upgrade and system prune ([#725](https://github.com/UOR-Foundation/prismpm/issues/725)) ([40ecfe1](https://github.com/UOR-Foundation/prismpm/commit/40ecfe1edc1fbdb03df9701ee626b6c0a9cde7ca))
* **prism-code:** reused proof terms are judged again, and builds stay inside a serverless boundary ([#715](https://github.com/UOR-Foundation/prismpm/issues/715)) ([17d3b10](https://github.com/UOR-Foundation/prismpm/commit/17d3b106f2276047d8c8dbbdb96983a86a7122ac))
* **prism-code:** set a rendered kernel's `invocations` override, and run LexLean's first render of kernel 1 ([df19de0](https://github.com/UOR-Foundation/prismpm/commit/df19de03ba58e88872099b7100f36880b4164613))
* **prism-code:** skills are admitted by a LexLean skill gate that Lean's kernel proves before setup writes them ([bafb94f](https://github.com/UOR-Foundation/prismpm/commit/bafb94f72d50ca2343ccc27419c27cadf23fc442))
* **prism-code:** skills are admitted by a LexLean skill gate that Lean's kernel proves before setup writes them ([b7d68bf](https://github.com/UOR-Foundation/prismpm/commit/b7d68bfc7d9b43b12cac9b48ec6b0a82cdaa5214))
* **prism-code:** the guided build runs no local image; the hosted verifier is the default prover ([#724](https://github.com/UOR-Foundation/prismpm/issues/724)) ([cd2a757](https://github.com/UOR-Foundation/prismpm/commit/cd2a75744a6e4562eaf5bc7e3ceb41be28fcc547))
* **prism-code:** the WebGPU bridge runs LexLean's WGSL kernels and reads back their u32 words (S5d, DK-48) ([6e7853f](https://github.com/UOR-Foundation/prismpm/commit/6e7853fa90243cd198cfc3c093d4ad5fd5c4f93b))
* **prism-code:** the WebGPU bridge runs LexLean's WGSL kernels and reads back their u32 words (S5d, DK-48) ([ee5127f](https://github.com/UOR-Foundation/prismpm/commit/ee5127f4a0b81df92f4b0d246318abd2bfd8f593))
* **prism-code:** verify --lean, build --check and setup prove on Lean's kernel in this process ([1d89099](https://github.com/UOR-Foundation/prismpm/commit/1d89099344b99862636b196eb9d3d6099dff6931))
* **prism-code:** verify --lean, build --check and setup prove on Lean's kernel in this process ([9f20855](https://github.com/UOR-Foundation/prismpm/commit/9f20855c78fe6d16c6e91dba29be6bda4a6f950f))

### Breaking Changes

* **prism-code:** the guided build runs no local image; the hosted verifier is the default prover ([#724](https://github.com/UOR-Foundation/prismpm/issues/724))
* prism/spec.json, prism_spec, prism_answer and check --spec are gone. A Docker-free build is unavailable until LexLean runs as WebAssembly.
* **prism-code:** prism/spec.json, prism_spec, prism_answer and check --spec are gone. A Docker-free build is unavailable until LexLean runs as WebAssembly.

### Bugs Fixed

* **lean-prover:** start the workflow, release the package, and read its codes in the register test ([8d38364](https://github.com/UOR-Foundation/prismpm/commit/8d3836411e8152bfee9f89f7f4c81a3594a31843))
* **prism-code:** name the bridge's own kernel conventions, and wait for the page's origin in the headless test ([b7b1cca](https://github.com/UOR-Foundation/prismpm/commit/b7b1cca297baf06483bd94c4c2061c9ab0570b36))
* **prism-code:** raise the webgpu codes where the registry test reads them, and pin ./webgpu in the export map ([54988c7](https://github.com/UOR-Foundation/prismpm/commit/54988c7811b8406db72c22a6f43193b14b6dcbfd))

### Other Changes

* **lean-prover:** content-addressed, parallel kernel judging in the sealed prover ([3511a67](https://github.com/UOR-Foundation/prismpm/commit/3511a671628b3c544bf137460dc650507a0fd811))
* LexLean 0.4.3 and Lean 4.32.2, the kernel soundness release ([#719](https://github.com/UOR-Foundation/prismpm/issues/719)) ([452337b](https://github.com/UOR-Foundation/prismpm/commit/452337b404b7150543b838a4722fed9d5827dc8a))
* **prism-code:** every proof on a machine makes the next one cheaper ([4ab4dd5](https://github.com/UOR-Foundation/prismpm/commit/4ab4dd50f522dad357456ab7f43fb3a3fea7224b))
* **prism-code:** exp2Neg's table is the model's Engine.Gpu::exp2Table ([3829199](https://github.com/UOR-Foundation/prismpm/commit/38291996abeebcb67f100b146a0c60c34891fc4e))
* **prism-code:** record Lean rejecting two planted defects in model/webgpu-bridge ([f2834c7](https://github.com/UOR-Foundation/prismpm/commit/f2834c78d663206721a4ff1ee91d470d1d15eb9b))
* **prism-code:** removing Chrome's profile never fails the WebGPU test ([494effe](https://github.com/UOR-Foundation/prismpm/commit/494effecc1493261d1e66b87979d4ca55b17522a))
* **prism-code:** run LexLean's canonical renders of kernels 1 and 2 on WebGPU ([47ab8f1](https://github.com/UOR-Foundation/prismpm/commit/47ab8f10a1db5c816966e9b67f398174e5d4dafc))
* **prism-code:** SwiftShader's Vulkan flags only on Linux ([e4d2d02](https://github.com/UOR-Foundation/prismpm/commit/e4d2d027b4db775e64bb546c4ce7aa57e9f5b06d))

## [0.9.5](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.9.4...prism-code-v0.9.5) (2026-11-16)

### Features Added

* **prism-code:** a rule app's page asks for every module at once and keeps its kernel's library load as an image ([#709](https://github.com/UOR-Foundation/prismpm/issues/709)) ([ed8c819](https://github.com/UOR-Foundation/prismpm/commit/ed8c819c539956b6b730171769553c34b0c56009))
* **prism-code:** a rule app's page reuses what this browser already fetched and proved ([#706](https://github.com/UOR-Foundation/prismpm/issues/706)) ([4dc9e88](https://github.com/UOR-Foundation/prismpm/commit/4dc9e8866791658b858d4cc58050fa7e82579934))
* **prism-code:** prove and build a rule app with no Docker, modelled in LexLean ([#692](https://github.com/UOR-Foundation/prismpm/issues/692)) ([#694](https://github.com/UOR-Foundation/prismpm/issues/694)) ([81af326](https://github.com/UOR-Foundation/prismpm/commit/81af3265299fac2f25949c70a10a76d77727351a))

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** setup --pull pulls outside a project, and Claude Desktop keeps the prism server ([#705](https://github.com/UOR-Foundation/prismpm/issues/705)) ([812e053](https://github.com/UOR-Foundation/prismpm/commit/812e05358785c1928fa206afcc02d4781579b7e7))
* **prism-code:** the missing-image refusal names a setup that only gets the image ([#707](https://github.com/UOR-Foundation/prismpm/issues/707)) ([1811d50](https://github.com/UOR-Foundation/prismpm/commit/1811d507af53d345795e70e2e7f5ad94e5c8baa3))

## [0.9.4](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.9.3...prism-code-v0.9.4) (2026-11-16)

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** setup without --hosted adds no hosted server, and backs up what it changes ([#699](https://github.com/UOR-Foundation/prismpm/issues/699)) ([9808c28](https://github.com/UOR-Foundation/prismpm/commit/9808c28fb979a129746155483eb6ff0f36b0675e))
* **prism-code:** the open defects of the journey qualification ([#702](https://github.com/UOR-Foundation/prismpm/issues/702)) ([9663358](https://github.com/UOR-Foundation/prismpm/commit/96633586c9c9834af7a356644b96108ac08a5537))

## [0.9.3](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.9.2...prism-code-v0.9.3) (2026-11-16)

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** a session started over does not approve the app before it ([#698](https://github.com/UOR-Foundation/prismpm/issues/698)) ([025013b](https://github.com/UOR-Foundation/prismpm/commit/025013bbdb8b669966bf9eef8c3f2939875f271d))

## [0.9.2](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.9.1...prism-code-v0.9.2) (2026-11-16)

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** a draft's comparison word is read for the kind of field it compares ([#684](https://github.com/UOR-Foundation/prismpm/issues/684)) ([dd94bcf](https://github.com/UOR-Foundation/prismpm/commit/dd94bcf41beea21d84be2a3500e8e270f9217b32))
* **prism-code:** a stress suite for the agent journey, and the ten defects it found ([#695](https://github.com/UOR-Foundation/prismpm/issues/695)) ([8ea4a3b](https://github.com/UOR-Foundation/prismpm/commit/8ea4a3bcd073b9ef3af64246555e53c909bfd8fb))

## [0.9.1](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.9.0...prism-code-v0.9.1) (2026-11-14)

### Breaking Changes

None.

### Bugs Fixed

* **prism-code:** the version constant is 0.9.0, and release-please writes it from now on ([#674](https://github.com/UOR-Foundation/prismpm/issues/674)) ([e7b75b0](https://github.com/UOR-Foundation/prismpm/commit/e7b75b00a299f65e9c74a90d128e2ac1a5692d97))

## [0.9.0](https://github.com/UOR-Foundation/prismpm/compare/prism-code-v0.8.0...prism-code-v0.9.0) (2026-11-14)

### Features Added

* **holo:** holo v5 is a UORC archive named by κ (ADR-017) ([#663](https://github.com/UOR-Foundation/prismpm/issues/663)) ([7b48b4d](https://github.com/UOR-Foundation/prismpm/commit/7b48b4d4939a7fa42c623c4a596357384fbe1566))
* **prism-code:** a draft form of prism/spec/1, so a model only translates ([#667](https://github.com/UOR-Foundation/prismpm/issues/667)) ([cdced92](https://github.com/UOR-Foundation/prismpm/commit/cdced9240fd8456c215d56bb4982fa38136a8ad5))
* **prism-code:** prism/spec/2, a sealed JSON spec for apps that keep state ([#665](https://github.com/UOR-Foundation/prismpm/issues/665)) ([33a4b48](https://github.com/UOR-Foundation/prismpm/commit/33a4b48e477bfe1d1a0855e4150160cb87294707))

- A draft form of `prism/spec/1`, so a model only translates (#666, experimental). A draft holds what the user said: a `title`, the `fields`, the `rules` and the `otherwise` answer, and leaves out any of `purpose`, `outcomes`, `properties` and `examples`. `completeSpec` (`src/journey/complete.mjs`, pure: no clock, no randomness, no I/O) turns it into an ordinary whole spec, the same bytes from the same draft: the answers the rules give, in first-appearance order; a purpose from the answers and the fields and a name from the title; the first request each rule decides and one for `otherwise` as examples, at most six; and, when the draft has fewer than three guarantees, proposals read off the rules, up to three in all, each kept only when no request breaks it and each with a `why` that starts "Proposed by Prism". A spec that holds all four members is not a draft: it comes back as before and nothing is proposed again, so a struck guarantee stays struck. It is still `prism/spec/1`; there is no new schema version.
- `prism_spec` takes a draft and completes it, returning `proposed` (the ids of proposed guarantees) and `notes`; a draft written to `prism/spec.json` is completed when Prism next reads it. The review lists proposed guarantees first, marked as proposed. The `prism_spec` input no longer requires `purpose` and `outcomes`. The MCP instructions and the skill tell a model to write only what the user said, compactly, and a guarantee only when the user stated one.
- A number field compared with a bare word that names another number field (`"value": "limit"`) is read as that field (`{"field": "limit"}`) when a spec is passed to `prism_spec`, and named in `notes`: a number is never compared with text, so it has one meaning. Measured with Qwen3 30B, it was every refusal of a rules-only draft. Reading `spec.json` strictly still refuses it, now saying how to write it.
- Two clean-ups when a spec is passed to `prism_spec`, each named in `notes`: an `invalid` listed among the answers that no rule, `otherwise` or guarantee answers is dropped (it used to be refused as `outcomes.reserved`), and a guarantee whose conditions no request can meet is dropped, only when every candidate request was tried. The stored `spec.json` is the spec after the drops, and its address is the seal.
- `checkSpec` completes and checks a spec in one call, and `repairMessage` says what to tell its author: a guarantee the rules break is named as the JSON that was written, beside the rule that decides against it and the request that shows the conflict, with the two ways out; any other refusal is given in the checker's words. `prism_spec` returns it as `repair`.
- `DRAFT_JSON_SCHEMA` and `SPEC_JSON_SCHEMA` (`src/journey/spec-schema.mjs`): `prism/spec/1` as JSON Schema, the draft form and the whole spec, for a caller that can hold a model's answer to a schema. Both are closed, and number bounds are whole and not negative.
- `prism/spec/2`, the JSON spec of an app that keeps state between steps (#664, `docs/proposals/664-stateful-spec.md`, experimental). Bounded `state` with a start, `actions` with inputs and ordered rules whose `change` sets, adds to or subtracts from the state, an `otherwise` per action, properties over every reachable state, and examples as sessions. It is read as strictly as `prism/spec/1`, with its own registered refusals (`STATEFUL_REFUSALS`), renders to the same bytes from the same JSON, and carries the same seal, `[prism/spec/2 blake3:<hex>]`, so `prism-code check --spec` holds a stateful app to its JSON. Lean proves the bounds and each property by induction over a session's steps, every theorem `linear_arithmetic`. A session runs on the text profile as one request, its steps separated by `;`, answered with the last outcome and the state. `prism_spec` takes either schema; a model still writes only JSON. A stateful app builds on this machine only for now: the GitHub template is for decision apps.
- An unknown `schema` in a spec is refused as `spec.schema`, naming both schemas, rather than as an unknown member.

### Breaking Changes

* **holo:** holo v5 is a UORC archive named by κ (ADR-017) ([#663](https://github.com/UOR-Foundation/prismpm/issues/663))

### Bugs Fixed

* **prism-code:** the 0.8.0 changelog entry lists its sections in the required order ([#671](https://github.com/UOR-Foundation/prismpm/issues/671)) ([d017786](https://github.com/UOR-Foundation/prismpm/commit/d017786d78e20993f8732712882d34b165b26f31))

## [0.8.0] - 2026-11-13

### Features Added

- Docker's spellings work as Docker users type them (#347). `prism-code ps` and `prism-code logs` are `containers ps` and `containers logs`; `container`, `image` and `volume` name the same groups as `containers`, `images` and `volumes`, so `prism-code container ls -a` and `prism-code image ls` work; `containers ls` lists as `ps` does. `prism-code run calc:latest <input>`, `prism-code inspect calc:latest`, `prism.containers.run('calc:latest', input)` and `prism.images.inspect('calc:latest')` open the image the local store keeps under that name; a path that exists still wins. The ten most common Docker tasks, spelled as Docker's CLI and SDK spell them, are a committed transcript (`test/fixtures/familiarity.json`) that `test/familiarity.test.mjs` runs against a local registry.
- `prism-code containers create|inspect|logs|ps|rm|run|start` and `prism-code volumes create|inspect|ls|rm` (#443, #445). `containers create` prints the id and takes `--volume <name>`. `ps` lists running containers, or every container with `--all`. `logs` prints the stored output. `start` runs a container created in the same process, because the store never keeps the input. `volumes` reads the capability grant and provider declarations of `--project <dir>` (default `.`). `create` prints the names of the variables a provider returned, and never their values.
- A client re-reads a container's record from its store on every `get`, `list`, `inspect` and `logs`, so a long-lived client sees what another client did: a start, an exit or a removal (#443). A run in progress in this process keeps its own record.
- The developer glossary marks `ps` and `logs` as available now (#443), since `containers.list` and `containers.logs` have their behaviour, and adds `ls` for listing store capability grants. `stop` still waits for #350.
- `prism.containers` has the rest of the module's verbs (#443): `dispatch(image, input)` runs once and returns the output as a call, removing the container and rejecting with the typed error of a failed run; `inspect(id)` and `logs(id)` take an id or unique prefix, and logs are served from the stored output, so a container read back from `PRISM_HOME` has them. `stop` waits for #350, which makes a run interruptible. A container records `allowUnverified`, and `unverified` says when a start ran past a refusing check, with the error and the warning given. `create` takes `volumes`, which go through `prism.volumes`; until host effects land (#216, #217) each is refused with its typed `CapabilityDeniedError`, kept on the record, before check runs, and the guest never starts (#445). `prism.volumes` and its records have real types. Conformance DK-43.
- `prism-code <module> <verb>` (#441): the command line has groups named after the modules. `images build|inspect|pull|push|verify` and `containers run|rm|inspect` are, for now, the same commands as the flat verbs they name, which stay. A module's verbs are listed once, in `src/cli/<module>.mjs`; `prism-code images` alone is a usage error naming its verbs, and `prism-code images --help` prints them.
- The developer surface is checked against the developer view's glossary (#347). The glossary is declared once, as the LexLean model `bindings/src/Foundation/Views/V1/Developer.lex.tex`, which renders [docs/developer-glossary.md](../../../docs/developer-glossary.md). `developer-surface.json` lists every verb and flag of the help, every namespace and method of the client, and the deprecated aliases; a test keeps it equal to the package, and `cargo xtask check-developer-view` refuses a name outside the glossary, a canonical term the view renames (`holo`, `history`, `instance`, `fingerprint`), a Docker verb taken before Prism has its behaviour (`ps`, `stop`, `logs`, `images`, `tag`, `rmi`), and an alias the model does not declare.
- Trust in `verify`, signing in `auth` (#449, #447, experimental). `prism.verify.pullClosure` judges what a pull fetched, steps 4 to 8 of the push and pull design: the claims about the bytes, the attestation subjects, the verdict under the policy and, with a signer, a passing bundle; `images.pull` and `experimental_pull` now get their answer only from it, with the same checks and errors as before. Every signature goes through an `auth` identity: `auth.identities.from(options)` turns the flat signer options `attest`, `signStatements` and `push` take into one, and the signing code moves out of `attest.mjs` into `auth`'s own `signing.mjs`. `experimental_attest` and `experimental_signStatements` are unchanged in `prism-code/node`. A keyless failure before any token was read keeps its `cause` through `auth`, as it did through `attest`.
- Every error code prism-code raises is registered (#448). model/sdk-diagnostics.toml now holds all 172: the code of each error class with its class, and every check code of a `PrismCodeError`, each owned by its module's capability (AL-07 verify, OC-11 images, SE-09 auth, DK-39 networks, DK-41 client, containers and system, CT-12 errors), and ERRORS.md lists them. test/fixtures/unregistered-codes.json is gone: the test fails on any code raised without a row, any code built from a variable, and any row no longer raised. The `export.*` refusals are raised as literal codes.
- `prism-code attest --unsigned` and `--statement <file>` (#582) sign what `prismpm` wrote: `--unsigned` signs each unsigned statement in the holo, such as the provenance `prismpm build` writes, in its place and over the same payload bytes; `--statement` signs a whole statement, such as the `proof-statement.json` `prismpm verify` writes, after checking that every subject is a content blob of the holo. Keyless on a GitHub Actions runner, or with `--key`. `experimental_signStatements` is the same from `prism-code/node`. A holo built on Actions and signed this way reaches P2 under a signer policy that names the workflow.
- `prism-code build --remote github` trusts the repository's own workflows as the signer when it checks the holo that comes back (#582). The verdict counts a statement signed into the holo only when a workflow of that repository signed it through GitHub's OIDC issuer, so a build that signs its proof statement keylessly reaches P2. Before, the check named no signer and every remote build was P0. `repositorySigner(repo)` is that signer policy.
- `prism-code generate --lang python` (#289): a package from the same code model, importing only the standard library (Python 3.9 and later), typed so that `mypy --strict` passes and laid out as `black` lays it out at 100 columns. `world.py` holds `WORLD`, `EXPORTS`, the protocol `Guest` and `dispatch`; the application's module holds the typed client (`Calculator`, `Operation`, `CalculatorErrorCode` with the model's messages, `CalculatorError`, `ResponseError`, `MODEL`), or a client over bytes. The test replays every typed acceptance vector, as the real guest answers it, through the Python client with `python3`. `--lang` now takes `js`, `rust` and `python`.
- `prism-code generate --lang rust` (#289): a crate from the same code model as `--lang js`, with no dependencies and no `unsafe`, already formatted as `rustfmt` lays it out. `world.rs` holds `WORLD`, `EXPORTS`, the trait `Guest` (the world's exports and memory, to implement over any WebAssembly engine) and `dispatch`, the world's request protocol over it; the application's module holds the typed client (`Calculator`, `Operation`, `CalculatorErrorCode` with the model's messages, `CalculatorError`, `MODEL`), or a client over bytes when the model has no typed operations. The test builds the generated crate, runs clippy with warnings denied, and replays every typed acceptance vector, as the real guest answers it, through the Rust client.
- `prism_build` names the stage that is running (#585). Each step of the build script, and each stage `prismpm verify` reports under `PRISMPM_PROGRESS` (Lean proof, Lean export, Rust, WebAssembly, the holo, the acceptance run), becomes a `Stage: ...` line, so `latest` changes as the build moves on. An SDK image whose prismpm predates those lines still reports the script's steps.
- Gap telemetry (experimental). The journey records, as a fingerprint in `$PRISM_HOME/gaps.jsonl`, what a user asked for that Prism or Lean could not do: an answer or spec a validation rule refused (each refusal now names its rule), a valid spec that does not come back from its own answers, a property Lean did not prove that no sampled request breaks, and a generated model the toolchain refused. A fingerprint holds the kind, a construct from a fixed vocabulary, the diagnostic code and the version, and nothing the user wrote. The next call to the hosted verifier carries the unsent fingerprints, counted, in its `_meta` under `foundation.uor/prism-gaps` (`prism/gaps/1`), with a random install ID. `PRISM_TELEMETRY=0` or `DO_NOT_TRACK=1` turns it off; `setup` prints one line saying so, and `--json` reports it as `telemetry`.
- `src/images-namespace.mjs`, the `prism.images` namespace (#442, experimental): `build`, `pull`, `push`, `inspect` and `verify`, reached as `prism.images` on the client (#441). See the root CHANGELOG.
- `src/image-store.mjs`, the local image store (#349, experimental): `prism.images.list`, `get`, `tag`, `remove` and `prune`; `build` and `pull` write into it, `push` reads from it, and `system.df` and `system.prune` cover images. `fileImageStore`, `memoryImageStore` and `imagesDirectory` in `prism-code/node`; `createPrism({ imageStore })`. The CLI gains `images ls|tag|rm|prune` and the top-level `images`, `tag` and `rmi`. See the root CHANGELOG.
- The nine modules on one client (#441, #446, experimental): `createPrism()` returns `images`, `containers`, `networks`, `volumes`, `system`, `auth`, `errors` and `verify`; `Prism.fromEnv()` in `prism-code/node` configures it from this machine. `prism.system` (`info`, `version`, `df`, `prune`, `events`), `containers.list` and `containers.prune` are new. See the root CHANGELOG.
- `prism-code system info|version|events|df|prune` and `prism-code auth login|logout` (#446, #447, experimental), with `login` and `logout` as top-level spellings. `info` and `version` name the toolchain and builder image the project's `prismpm.lock` pins; `events` reads create, start, die and destroy from the container store, since there is no daemon, and follows it until `--until`; `prune` asks first unless `--force`. `login` checks the credential with the registry (`GET /v2/`) before storing it where Docker would, and reads the password only from `--password-stdin` or a prompt that does not echo: `-p` and `--password` are refused, and nothing printed or thrown holds the secret. Every verb takes `--json`.

### Breaking Changes

- Every app carries a seal: the UOR content address of the `prism/spec.json` it was built from (`blake3:<hex>`, the kappa its canonical bytes hash to, the same name a holo labels its own blobs with). It rides in the model's description, so it is inside the holo's model blob, whose label is that blob's content address and whose bytes the footer covers; changing the seal changes the holo and the integrity check refuses it. `prism-code check <holo> --spec <file>` holds an app to a spec and fails when it was built from another, or carries no seal; with no flag, a `spec.json` beside the holo is reported. A build whose holo seals another spec is refused.
- `prism/spec.json` is the one input of every Prism app, and the model is rendered from it alone. An agent writes or edits that JSON; Prism reads it strictly, keeps it as canonical JSON (RFC 8785) and records its SHA-256 as `specHash`. The same JSON always gives the same LexLean, byte for byte, whatever the clock, time zone, locale or working directory.
- Reading a spec refuses what it used to accept: a member `prism/spec/1` does not define (`json.member`), a duplicate key (`json.duplicate`), a number that is not a whole number within plus or minus 2^53 (`json.number`), and text that is not JSON (`json.syntax`), each naming its JSON path. `prism_spec` holds an agent's spec to the same rules, so a tool call and a hand-edited file are refused alike.
- A model that is not what `prism/spec.json` renders to is refused at build, naming the files that differ. The model is generated, never edited.
- `prism_start` and `prism_spec` read `prism/spec.json` each call: an edit an agent made to that file directly becomes the spec, reported as a note. A `spec.json` that does not read blocks `prism_prove` and `prism_build` with its refusal, instead of building from a stale session.
- `spec.json` holds canonical bytes, not pretty-printed JSON. A tool that read the old formatting still parses it; nothing else changes.

- `setup` adds the hosted lexlean server (`https://mcp.uor.foundation/`) to agents only with `--hosted`. Without it, each agent gets the local Prism server and nothing else; an entry already there is left as it is.
- A proof may rest only on `propext`, `Quot.sound` and `Classical.choice`. The guided path used to record whatever axiom set Lean observed and prove again, so a proof resting on `sorryAx` or `Lean.ofReduceBool` (native_decide) passed; it is now refused, naming the declaration and the axiom.
- `init --sdk-image` relocks the template's LexLean project with the image's own compiler before `prismpm update`, so a template lock older than the image no longer fails with `LLC0102`. Every bind run has `--network none`. `prismpm update --toolchain` still reads the image's index from its registry, so binding is not yet fully offline.
- The build result says where Lean proved the model (this machine, the hosted verifier or the GitHub gate), and claims nothing when no proof of the model is recorded. Acceptance vectors are reported as tested, never as verified.

- One canonical path for every app. `build --unstable-author` and `check <holo> --unstable-author`, where an agent wrote the model, are removed; `build --unstable-author` now exits 64 with `unknown option --unstable-author`. An app comes from one `prism/spec/1` spec through the guided path.
- Nothing is sent to the hosted verifier unless asked. `verify --lean` and `build --check` run in the SDK image on this machine and use the hosted verifier only with `--hosted`; with no lockfile they exit 64 and name `--hosted`. The guided path proves locally unless `PRISM_CODE_TIER=hosted`, and builds locally unless the caller names a repository or `remote: github`.
- An integrity failure fails every policy, P0 included. `check` adds the reason `policy.integrity` and exits 1 for a damaged holo whatever the policy's minimum; `run-policy.json` with `minimum: P0` no longer passes one.
- The spec is never altered. Text that the model or its documents cannot carry as written is refused as `text.character`, `text.length` or `text.space`, naming the character, its code point and its JSON path, instead of being stripped, collapsed or cut.

- The developer view's glossary (#346, #347) renames two spellings of the command line, each kept as a deprecated alias through 0.8 that prints one warning naming the new term and is removed in 0.9.0:

  | Was | Now | Why |
  |---|---|---|
  | `prism-code history <app.holo>` | `prism-code record <app.holo>` | the developer view calls a history a recording, and `docker history` lists an image's layers |
  | `--holo <path>` (`replay`, `dev`) | `--image <path>` | the developer view calls a holo an image; `.holo` files keep their name |

  Verbs that `prism-code` hands to `prismpm` keep `prismpm`'s flags. Nothing below the developer surface changes: the `prism/history/1` schema, `Application.history()`, predicate URIs and error codes keep their names.
- `prism-code check` without a holo is removed (#584). It was the 0.2.0 spelling of `build --check`, announced as removed in 0.4.0, and still ran through 0.7.2 with a warning that named that version. It is now a usage error (exit 64) that names `prism-code build --check`. Migration: replace `prism-code check [args]` with `prism-code build --check [args]`.
- `load()` refuses an altered holo (#583). When the footer is not the BLAKE3 of the body, a content blob does not hash to its label, or the manifest, directory and provenance name different blobs, `load`, `loadArchive` and `fromFile` reject with `DigestMismatchError` (`code` `digest_mismatch`, `check` `holo.integrity`), and so does `loadClosure` when a closure file does not match its provenance. Before, the application opened and dispatched, and only `identities.verified` said otherwise. `{ allowUnverified: true }` opens it as before. `prism-code vectors` and `history` refuse it too; `--allow-unverified` replays it, and `vectors` then exits 1.
- `holo.verify()`, `holo.inspect()` and `prism-code check` give no verdict (`archive.table`) on any archive the Wire codec refuses (SPEC section 3), as the Rust verifier does: content blobs out of label order, an application manifest that is not the Wire template, a manifest reference that names no blob, a section kind or extension name out of place, or a row count other than eight (nine with the attestation row last). Such an archive used to get a failing verdict.

### Bugs Fixed
- A holo with one byte altered is refused as an integrity failure at load and at `run`, under every policy, before anything inside it is read. Before, a flip that left a text section invalid UTF-8 escaped as a raw `TypeError` (exit 70), and a flip inside a document or the manifest was named as that document's error. Every such refusal is now `digest_mismatch` with check `holo.integrity`, its message starts with `integrity failure:`, and `run` exits 1; only damage to the header or the section table, which locate the footer, is still refused structurally.
- A built holo says plainly that it does not carry its proof (#582). `prism_build` and its run note now say that the holo holds no signed proof statement, so the default `prism-code check` reports P0. The verdict's reasons for a holo with no attestation section no longer cite closed issues #266, #267 and #284, and now read as the Rust verifier's do: "The holo carries no provenance statement." and the same for proof and replay.


## [0.7.2] - 2026-11-09

### Breaking Changes
None.

### Bugs Fixed
- The approval card starts with an editable App name field. The instructions said "app name" without saying it is an input, and an agent showed it in the card's header, where it cannot be changed. The instructions and the skill now ask for an App name field, with the ID and repository name it gives shown under it.

## [0.7.1] - 2026-11-09

### Breaking Changes
None.

### Bugs Fixed
- The review no longer says a rule "never decides anything" when it does. The check samples requests like an odometer, last field fastest, and stops at a limit, so in a spec with many fields the first field barely moves and its later choices are never reached; a seven-field filing spec had nine such rules flagged. A rule is now called unreachable only when every combination was tried.
- The approval form is an editable card, not a multiple-choice question. The instructions said "one editable form with an approve button", and an agent read its own question dialog as that form, which shows the spec as fixed text. The instructions and the skill now ask for an editable card, the app name first and a text box per part, and never a multiple-choice question.
- setup describes the prism server as checking the spec the agent drafts, not asking for it.

## [0.7.0] - 2026-11-09

### Features Added
- The guided journey starts from one sentence (experimental). The agent drafts the whole spec, passes it to `prism_spec` to be checked (every example against the rules, every property for a counterexample), and shows it once for approval, properties first; `prism_build` waits for that approval. The six questions remain for what the agent cannot infer. `prism_spec` now declares the `prism/spec/1` shape as its input schema, so any agent can draft a spec without reading the source.
- A spec can say why: a reason (`why`) for each rule and property and for the fallback (`otherwiseWhy`), what each field (`means`) and answer (`meanings`) means, and what the app does not decide (`limits`). They are optional and no proof depends on them. Each is kept with what it describes, so a rule's reason survives a revision and is dropped when that rule changes. The review lists guarantees first, then rules, request and answers, and notes a property with no reason.
- `prism/SPEC.md` is an [OpenSpec](https://openspec.dev) spec: `## Purpose`, then a `### Requirement:` with SHALL and a `#### Scenario:` with WHEN and THEN for every guarantee and rule, each marked proved by Lean or tested. A scenario uses the user's own example when one fits, else a request the rules decide. A template instance carries it at `openspec/specs/<name>/spec.md`.
- The prism skill and the server's instructions ask an agent that can show UI in the chat for one editable approval form: the app name first, with the ID and repository name it gives, then the spec's parts, and an approve button that sends the reply.

### Breaking Changes
- `prism/SPEC.md` has a new layout (the OpenSpec one above); a reader of the old headings (`## Request`, `## Rules`, `## Properties`) finds them gone.
- A property is now stated only over the choice codes a request can carry, so the proofs module of an app with a choice field changes, and a rebuild of such an app has a new fingerprint.
- The server's greeting and instructions describe the one-sentence flow, not six questions.

### Bugs Fixed
- An `always` property over an app with a choice field could not be proved: the generated theorem also covered choice codes no request can carry, where no rule naming a choice matches. Each property's test now bounds every choice field, as SPEC.md already claimed (every property holds for every request that decodes).

## [0.6.0] - 2026-11-09

### Features Added
- Every new app the guided journey builds is an instance of `UOR-Foundation/template` (experimental), with the template's frame, page, gate and a GitHub Pages URL. Once the user approves a repository name, `prism_build` with `repository` creates it from the template (public, Pages built by workflow), clones it beside the app's folder and writes the app into it:
  - the model and proofs in `app/`, both as entrypoints, so `prismpm verify` has the Lean kernel check every property's theorem in the gate;
  - `app/lexlean.lock` recomputed for the app's project files;
  - one claim per stated property (`XX-01`, two letters from the app's name): a row in `model/ids.toml`, a scenario in `features/suites/<suite>.feature`, and a test in `crates/conformance/tests/<suite>.rs` that pins the theorem's condition and statement;
  - `CONFORMANCE.md`, and `site/app.json` with the app's name, purpose, live URL, repository, claims, theorems and the hosted proof's attestation. The template's example app is removed.

  It then pushes and waits for the gate (`bootstrap`) and the page (`pages`). When both pass, it fetches the live holo, replays its acceptance vectors here and returns the live URL. A later build reuses the clone. The page's social card and icons are drawn by the template's Pages run (UOR-Foundation/template#58), so the author needs neither Python nor Pillow.
- The generated LexLean is canonical as written, so a template instance's `lexlean fmt --check` passes with no SDK image here. Declarations are laid out as `lexlean fmt` lays them out: a record or list stays on one line when it fits in 100 columns, and otherwise breaks one entry per line. The model and proofs of three specs of different shapes are pinned by digest, after `lexlean fmt` left them unchanged.
- The guided journey builds without Docker by default. `prism_build` builds in the SDK image when it is on this machine, else on GitHub Actions when a GitHub token is there (`GITHUB_TOKEN`, `GH_TOKEN` or `gh`), else in the image after downloading it; `remote: "github" | "local"` and `PRISM_CODE_TIER=local` choose. An app with no repository gets `needs: "repository"` and a suggested `<login>/prism-<name>`. In an existing repository with a github.com origin, `prism_build` commits only Prism's paths (the app folder, `.github/workflows/build.yml`, the root `prismpm.lock`) and builds that commit, which this machine verifies as `build --remote github` does; a user file the commit does not name stays out.
- An app is pinned to the default SDK image without Docker. `prismpm.lock` and `standards.lock` depend on the image alone, so the GitHub path reads them, and the template's `build.yml`, from `UOR-Foundation/template` at a pinned commit, each checked against a pinned SHA-256 before it is written; a file that differs is refused.
- A local run keeps the SDK's caches on disk without `setup --local`. When no config records Docker, the first command that runs the image records what it found in `$PRISM_HOME/config.json` with `cache: true`, so later runs skip the probe and mount the per-image cache volume (Docker creates it on first mount) in place of the 2 GB tmpfs. A record without `cache` now counts as on; `cache: false` or `PRISM_CODE_NO_CACHE=1` turns it off, and `PRISM_DOCKER` is never recorded.
- `setup` ends with numbered next steps: `gh auth login` when there is no GitHub sign-in, a restart of the preferred agent when setup added a server to it, and the first sentence to ask it. `--json` reports them as `next`.

### Breaking Changes
- A plain `setup` no longer looks at Docker, the SDK image or its cache volume, so its machine rows are `node`, `endings` and `github`. `--local` plans the other three, and `--pull`, `--image` and `--machine-only` imply it. Outside a repository the `github` row now reports the GitHub sign-in (`ok` or `manual`) where it said `skipped`. The agent rows print under `your agents`, with a line naming each server, `lexlean` and `prism`.

## [0.5.1] - 2026-11-07

### Breaking Changes
None.

### Bugs Fixed
- The tiers find `prismpm.lock` here or in a parent directory, up to the repository's root. In a template instance's `app/`, `build --check` and `verify --lean` used to run hosted even with the SDK image on the machine, and said there was no image; `verify --lean --local` there now runs in the image the root lockfile pins. A hosted tier's first line says why it is hosted (`--hosted`, no lockfile, no image, or, for `build --check`, no `prismpm.toml` for `prismpm check` to read), and the `skipped prismpm check` line no longer offers to pull an image that is already here.
- A proof the hosted verifier refuses is printed as `file:line:column: CODE message`, with Lean's goal under it (at most 20 lines), where it used to stop at the message's first line.
- `--help` after any built-in command prints that command's usage and options and exits 0, without reading a lockfile or reaching Docker. `build --help` at a project's root used to announce a 5.5 GB download and start the image for `prismpm build --help`; `setup --help` and `build --remote github --help` were refused as unknown options.
- `setup` leaves a `.gitattributes` whose root rule turns conversion off (`* -text` or `* binary`) as it is, since such a file already keeps sources LF as committed, and an appended `* text eol=lf` would have overridden it.
- A hosted `build --check` checks exactly the files under `src/`. It asked the server for `all`, which on a draft also covers the profile's own `Contract` module, so the count read "sending 4 files" then "5 modules"; it now sends no `all` and the server selects the draft's files (lexlean-mcp#88).
- `build --check` says that it checks syntax and types, not proofs. The hosted tiers say what "unlisted" means: nothing lists or searches a draft, but anyone with its ID can read it.

## [0.5.0] - 2026-11-07

### Features Added
- `build --remote github` (experimental): the repository's own GitHub Actions builds one commit and this machine verifies what comes back, so no Docker, SDK image or toolchain is needed here. The commit is pushed to `refs/heads/prism/build/<sha>`, the template's `build.yml` runs `prismpm verify` in the SDK image and uploads `prism-build-<sha>` with the holo, its build directory, `build.json` and the run's provenance signed by `actions/attest-build-provenance`. Before anything lands under `.prism/build/`: the artifact names this commit and repository, the holo's SHA-256 is the one recorded, the provenance's subject is that digest and its build names this repository and commit, the signature verifies for a workflow of this repository through GitHub's issuer (prism-code's Sigstore verifier, else `gh attestation verify`, else refused), `check` passes at the P0 policy (or `--policy`), the fingerprint matches, and every vector replays here. Refusals are `remote.*` (exit 2); a flipped byte is `DigestMismatchError` (exit 1). `setup` gains a read-only `github` row (origin, token source, `build.yml`), and the journey's `prism_build` takes `remote: "github"`. The template's `pages.yml` carries a copy of `build.yml`'s SDK and signing steps (its gate forbids calling a workflow by path), so the published page and the remote build come from the same step with the same signed provenance.
- The hosted tiers (experimental). `verify --lean` and `build --check` run on the hosted verifier at `https://mcp.uor.foundation/` (profile `prism-app`) when the SDK image is not on this machine, and in the image when it is; `--hosted` and `--local` choose, and a flag of `lexlean` or `prismpm check` keeps the tier in the image. Only the files under `src/` are sent, unlisted but not private, and each run says so. A project whose only source root is not `src`, or that names a lexicon package the profile does not carry, is refused with `hosted.layout`. `verify --lean` names the project's entrypoints as the files to verify and passes only when each entrypoint's module comes back verified (`hosted.coverage`); its record goes to `.lexlean/hosted/<attestation_id>.json` (`prism/hosted-verification/1`). A hosted `build --check` checks `prism.toml` here and `lexlean check --all` there, and prints that the lockfile and SDK pins were skipped. Not the same bytes as a local verify: the profile has its own `module_prefix`, and `axioms` still needs the image.
- The guided journey proves without the image (experimental). `prism_prove`, and the proof `prism_build` starts with, runs on the hosted verifier when Docker or the SDK image is missing (`PRISM_CODE_TIER=local|hosted` chooses), naming every module under `prism/src/`, the proofs module included, so the answer counts only when each comes back verified. Wrong axiom sets are corrected and proved again as in the image, a property Lean refuses is found by the line the verifier names, and Lean warnings filed under LLV7002 no longer read as failures. `prism_build` downloads a missing image itself, saying so first, instead of refusing; the old refusal pointed at `setup`, which no longer downloads it.
- `prism-code mcp`, the local Prism MCP server, and its place in `setup` (#325, `docs/proposals/325-prism-journey.md`, experimental). The server asks six questions (purpose, fields, outcomes, rules, properties, examples) and checks each answer as it arrives: a property the rules break returns the request that breaks it, and an example the rules contradict returns the rule that decides it. The spec (`prism/spec/1`) becomes a LexLean text application written for the user, each property a `linear_arithmetic` theorem in a proofs module that the build does not compile, and acceptance vectors from an evaluator with the model's semantics. `prism_build` proves, corrects axiom sets, builds the holo in the SDK image through the Docker and cache volume `setup` recorded, and replays the vectors through the guest. Proving and building run as jobs that outlast an agent's tool timeout and are not started twice by a second server. `setup` adds `prism` beside `lexlean` in each agent it configures, Claude Desktop included, and the `prism` skill describes the guided path.

### Breaking Changes
- `setup` no longer pulls the SDK image (`docs/proposals/lean-sdk-image.md`, steps 3 and the no-image default, experimental). The image row is `deferred` unless `--pull` is given or `--image` names one; `--no-pull` is now the default and is still accepted. The first `build`, `verify`, `axioms` or `conformance` that needs a missing image says it is about to download about 5.5 GB before Docker pulls it.

## [0.4.2] - 2026-11-05

### Features Added
- Browser closure v2: `verifyClosure` accepts `prismpm/browser-provenance/2` beside `/1` and checks every file digest it names; a file the caller did not supply, such as a font the browser fetches, is reported as unverifiable, and a supplied file it does not name is a mismatch. `export` accepts a release whose browser rows are exactly closure v1 or closure v2 and prints `prismpm/browser-export/2`. `BRAND_FILES`, `closureProfiles(stem)` and `PROVENANCE_SCHEMA_V2` are exported from the closure module.
- The `dev` studio uses the Hologram tokens on shadcn/ui anatomy: warm grounds, one brand mark, segmented tabs and cards, with text-safe pass, fail and warn colors in both schemes.
- The machine half of `prism-code setup`, the build tiers and `prism-code axioms` (experimental). `setup` now runs five rows before the agents: `node` (22 or later), `docker` (`docker` or `podman` on the PATH, or on Windows without Docker Desktop the first WSL distribution whose `docker version` answers, recorded in `$PRISM_HOME/config.json` so `check`, `build` and `verify` spawn it and mount the project under `/mnt/<drive>/`), `image` (the SDK image `prismpm.lock` pins or `--image <ref>`, pulled with its progress when missing; `--no-pull`), `cache` (a volume per image digest mounted at `/tmp` in place of the 2 GB in-memory tmpfs, which holds the SDK's 1.2 GB Cargo home on disk instead of in memory: a full verify of a chess model went from 814 s to 284 s on WSL; `PRISM_CODE_NO_CACHE=1` restores the tmpfs) and `endings` (`* text eol=lf` in the project's `.gitattributes`, with CRLF files counted). `--machine-only` and `--agents-only` take one half, `--json` prints `prism/setup-report/1`. `PRISM_DOCKER="<command>"` and `PRISM_DOCKER_MOUNT=wsl|native` override the probe; a delegated verb with no Docker exits 69 with the reason (`docker.missing`). `prism-code verify --lean` runs `lexlean verify` on the project's `lexlean.toml` (at the root or under `[model] source`) in the image without the Docker socket: every theorem and its exact axiom policy, about a minute. `prism-code axioms` compiles the project once and prints the axiom set Lean observes for every definition and theorem beside the declared one (`axioms.probe`, `axioms.project`, `tier.project` codes); `--write` sets each `axioms` member in its canonical place and runs `lexlean fmt`.

### Breaking Changes
None.

### Bugs Fixed
- `prism-code doctor` finds Docker the way `check`, `build`, `verify` and `axioms` reach it: the program `setup` recorded in `$PRISM_HOME/config.json` (Docker inside WSL on Windows included), `PRISM_DOCKER`, or a probe of the PATH. It used to look only on the PATH, so on Windows without Docker Desktop it reported "docker is not on the PATH" right after `setup` had configured Docker. Its error hook now covers `axioms` too.

## [0.4.1] - 2026-11-05

### Features Added
- `setup` installs one skill, `prism`, which ships in the package (`skill/SKILL.md`, the repository's `skills/prism/SKILL.md` byte for byte). It now covers building a new app from one sentence, every command, and the `lexlean` MCP server. It replaces the `prism-sdk` skill 0.4.0 fetched from uor.foundation: setup reads no network for skills, and removes the `prism-sdk` folder it installed, only where its marker is. The skill's generated tables are no longer padded, so it is 16 KB instead of 39 KB.

### Breaking Changes
None.

## [0.4.0] - 2026-11-05

### Features Added
- `prism-code setup [--agent <id>] [--dry-run]` and `prism-code open <holo://build link> [--dry-run]` (experimental): configure the UOR MCP server in Claude Code, Codex, Cursor and VS Code, install the Prism skills from uor.foundation, register the `holo://` handler, and hand the website's sentence to the agent. New modules `src/agents.mjs`, `src/open.mjs`, `src/handler.mjs`, `src/setup.mjs` and `src/setup-cli.mjs`, with no new dependencies. See the root CHANGELOG and the README section Set up your agents.
- `src/volumes.mjs`, the `prism.volumes` namespace (#445, experimental): `create`, `list`, `inspect` and `remove` over the capability file, not yet reachable from the package, because #441 connects the modules. See the root CHANGELOG.
- `pull` reads signed statements (#292, #270, experimental): its verdict is now `check`'s, so a signed holo reaches P1 and P2 with the signer named, and `experimental_pull` refuses a policy object that carries evidence. See the root CHANGELOG.
- `check` reaches P1 and P2 from the signed statements in a holo (#270, experimental): name the signer with `--key`, or `--certificate-identity`/`--certificate-identity-regexp` with `--certificate-oidc-issuer`, and pin `--trusted-root`. Without a signer a signed holo is P0. A holo with an attestation section no longer exits 2 with `format.revision`. See the root CHANGELOG.
- `prism-code dev [<dir>]` and the local studio (#288, `docs/proposals/288-prism-dev.md`, experimental): watches the model, rebuilds when the bytes of its sources change, judges the new holo with the `check` the command line runs, and serves a page on `http://localhost:4100` (`--port` moves it; a port in use is the error `dev.port`, never a silent move) with a Check tab (the verdict, the level, every reason, the time from the edit to the verdict) and a Replay tab, which says `unavailable` until `prism replay` reaches main and reads one file, `src/dev-replay.mjs`. The page is plain HTML with no framework, loads nothing from outside its origin, and judges the same bytes again with `@prism-code/verify`. A build that fails, or names no holo, leaves no current verdict. `--policy <file>` re-checks on an edit to the policy with no build; `--build <command>` and `--holo <path>` name a build of your own. `.github/workflows/dev-e2e.yml` measures edit to verdict with the real build and runs the page in a network namespace with only loopback.
- Policy files for `prism-code check` and `run` (#285, `docs/proposals/285-policy-file.md`, experimental): `--policy` takes a Rego file (`.rego`) or the name of a shipped policy. `default` (P2 or above, and the declared world within the granted capabilities) is now a file that goes through the same evaluator as a user policy, and `pure-only` and `provenance-only` ship beside it. A policy reads one versioned document, `prism/policy-input/1` (schema and types in `@prism-code/spec`), and decides with `minimum` and `deny`; it never changes the level and never lives in the holo. The evaluator in `@prism-code/verify` is a closed subset of Rego v1 with no dependencies, which refuses what it does not implement and whose answers are pinned against OPA; `parsePolicy`, `evaluatePolicy`, `policyInput` and `POLICIES` are exported. A policy that does not parse is `PolicyParseError` (`policy_parse_failed`) and one that cannot be evaluated is `PolicyEvaluationError` (`policy_evaluation_failed`), both exit 2; a denial is a verdict reason named by its rule, `PolicyDeniedError` (`policy_denied`), exit 1. CUE is not evaluated yet, and a `.cue` file exits 2. JSON policy files keep working. Every holo is still P0 until holos carry signed statements (#267, #268), so the default policy still fails every real holo.
- Containers in `prism-code` (#348, `docs/proposals/348-container-lifecycle.md`, experimental): one run of a holo is a container with Docker's states (`created`, `running`, `exited`), a start and finish time, an exit code and the returned output, kept until removed. `prism.containers.run(image, input)` returns it after it exits, `create` and `start` are the two-step form, `container.inspect()` reports `prism/container/1` with the state, the exit code and the image digest, and `rm: true` removes it on exit. `prism-code run <holo> <input>` (or `--input`) is the same lifecycle: stdout holds the output and nothing else, the process exits with the container's code, `--rm` removes it, and otherwise the record stays in `$PRISM_HOME/containers` (default `~/.prism/containers`) until `prism-code rm <container>`; `prism-code inspect <container>` reads it. `prism-code run <holo>` with no input still serves.
- `EXIT_CODES` and `exitCodeFor(error)` in `prism-code` (#348): 0 on success and a non-zero code for each `PrismError` subclass, the single table containers and the command line share. New codes: 10 `ProofMismatchError`, 11 `WorldMismatchError`, 12 `DeterminismViolationError`, 13 `ReplayError`.

### Breaking Changes
- `experimental_verify`, `experimental_createClient` and `Application.experimental_verify` no longer take `statements` (experimental). Self-written statements with `envelope: { verified: true }` raised a holo from P0 to a passing P2 with no signature checked. They are now refused as an unknown option, `policy.invalid`. `check` with a signer still reaches P1 and P2 from the signed statements in the holo. `@prism-code/verify` keeps the option, for callers that check signatures against a trust root they hold.
- `prism-code run <holo>` no longer exits 1 for every failed verdict (#348): it exits with the code of the error that explains the verdict. A provenance, document or policy reason, which is every holo today, stays 1; a proof reason is 10; a world outside the grant is 2.
- A `VerificationError` with no verdict that reaches the top of `prism-code` exits 2 instead of 1 (#348), such as `attest` on a holo whose footer does not verify. `check` keeps 0, 1 and 2 unchanged.

### Bugs Fixed
- `prism-code`, `prism-code/browser` and `prism-code/canonical` load where `node:` imports are unavailable, as the README always said: `prism-code/canonical` no longer imports `node:crypto`, a bundler targeting the browser leaves out `prism-code/node`, and a webpack bundle can open a closure by URL. The canonical API stays synchronous and its hashes do not change. Without `node:crypto`, `codeHash` computes SHA-256 in JavaScript and any other `algorithm` throws `canonical.algorithm`; Node 22.0 to 22.2 have no `process.getBuiltinModule` and count as such a host.
- Keyless `attest` and `push` no longer put the OIDC identity token in an error (#272). `@sigstore/sign` quotes a token it cannot parse, so a malformed `identityToken` or `SIGSTORE_ID_TOKEN` reached the message and stderr, and a service that quoted the token back did the same. The token and its JWT parts are now replaced with `[redacted]`. The class, `code` and `check` are unchanged, and a `SigningError` raised after a token was read has no `cause`.

## [0.3.0] - 2026-10-27

### Features Added
- npm `prism-code` 0.3.0, the first npm release since 0.2.0 (tag `prism-code-v0.3.0`, trusted publishing with provenance from `.github/workflows/npm-prism-code.yml`): it carries every `prism-code` entry in this section, including `check <holo>`, `init`, `manifest`, `attest`, `verify-attestation`, `run --policy` and `inspect <holo>`. The version is 0.3.0, not 0.4.0, because 0.3.0 is the first release that warns about bare `check`, which STABILITY.md section 6.1.1 removes in `prism-code` 0.4.0. `@prism-code/verify` is vendored into the package, so it needs no release for `prism-code`; `@prism-code/verify`, `@prism-code/spec` and `create-prism-code` stay unpublished.
- `prism-code inspect <holo> [--json] [--format <path>]`, `inspect(bytes)` and `Application.inspect()` (#271): the format revision, every section with sha256 and BLAKE3 of its bytes (ADR-015), the manifest, the model, the provenance, the declared world and the attestations, read from the section table without compiling the guest; `--json` prints `prismpm/holo-inspection/1` as canonical JSON, `--format` prints one value by dotted path and exits 2 when the path has no value.
- Build provenance (#268, `docs/proposals/268-build-provenance.md`, experimental, part 1 of 2): the statement every built holo will carry. `@prism-code/spec` gains the `schemas/attestation/provenance-v1.schema.json` predicate schema, the `HoloProvenance` types and the `PROVENANCE` constants (SLSA v1, build type `https://uor.foundation/prism/holo-build/v1`, modes `min` and `max`); `prism-code` gains `provenanceStatement`, `provenanceBundle`, `attachProvenance`, `readProvenance` and `resolvedDependencies`, which derive the statement from the archive and `prismpm.lock` (subjects the four content blobs, builder the pinned SDK image, dependencies the lock), write it as an unsigned bundle in the attestation section, and refuse a lock that does not describe the archive. Min mode records nothing that varies between runs; max mode adds arguments, platform, invocation id and timestamps. `Attestation.signed` reports whether any signature is non-empty. `prismpm build` does not write it yet: the Rust half, with `--provenance=min|max` and `--no-provenance`, follows #267's wire model change.
- `holo.verify()` and typed errors in `prism-code` (#276, experimental): `experimental_verify(holo, options)`, `Application.experimental_verify()` and `experimental_createClient()` return the `prism/verdict/1` of `@prism-code/verify` (vendored as one file, so the package still has no dependencies) and never report a level the evidence does not support; options come from `PRISM_MINIMUM_LEVEL`, the client and the call, in that order, and `throw: true` throws the failed verdict as the typed error that explains it. `PrismError` is the base of every error; `VerificationError`, `ProofMismatchError`, `CapabilityDeniedError`, `DeterminismViolationError` and `ReplayError` each carry a stable `code` and map to the check ids of a verdict reason. `PrismCodeError` is now a `PrismError` and keeps its codes.
- `prism-code attest` and `prism-code verify-attestation` (#272, experimental, `docs/proposals/272-attest-verify.md`): sign an in-toto statement about a holo into its attestation section, keyless with the GitHub Actions OIDC token or with `--key`, and check the bundles against a signer policy (exact `--certificate-identity` or `--certificate-identity-regexp`, and `--certificate-oidc-issuer`, or `--key`) with typed errors; `experimental_attest`, `experimental_verifyAttestations` and `experimental_verifyBundle` in `prism-code/node`. Uses the optional `sigstore` packages. `verifyTransparency` now also reads Rekor v1 `dsse` 0.0.1 and Rekor v2 `dsse` 0.0.2 entries, because the public instance still logs attestations to Rekor v1. The Rust half follows #267's wire change.
- The Verification API is Experimental in v0.5 (#277): `STABILITY.md` section 6 lists every CLI verb and flag, SDK export and verdict field that carries no promise until the v0.6 freeze.
- The WIT world as the holo's contract (#278, `docs/proposals/278-wit-world.md`, experimental): `@prism-code/spec` gains `WORLDS`, one row per guest contract with the WIT file's digests (the lock's `inputs.world`), imports and exports with lowered signatures; `inspect` prints the world's package, name, digests and whether the guest conforms; `holo.experimental_verify()` and `@prism-code/verify` check the guest module's import and export sections against the world (`world.contract`, withholds P1) and a `world` policy option shaped like `inputs.world` (`world.hash`, withholds no level); both raise the new `WorldMismatchError` (`world_mismatch`) with `throw: true`. A failed verdict is now explained by a rule the caller pinned (a digest, the world) before it is explained by a missing level. No holo byte changes.
- Capability sets, deny by default (#279, `docs/proposals/279-capability-sets.md`, experimental): a capability file, `prism/capabilities/1` (JSON Schema and types in `@prism-code/spec`), holds named sets of `allow-` and `deny-` entries for outbound hosts (`scheme://host[:port]` with `*` wildcards), key-value stores and variables; a resource is granted only when an allow entry matches and no deny entry does, and unknown members are errors. `prism-code run --capabilities <file> [--capability-set <name>]`, the `capabilities` and `capabilitySet` options of `load`, `loadArchive`, `loadClosure` and `fromFile`, `parseCapabilities`, `grantOf` and `Application.capabilities` (`allows`, `assert`) apply the `default` set unless another is named; with no file the holo is granted nothing. A denied resource or guest import throws `CapabilityDeniedError` with check `capabilities.<kind>` or `capabilities.import`.
- The `prism.toml` manifest (#280, `docs/proposals/280-prism-toml.md`, experimental): `[application]` (name, semantic version, description, authors), `[model]` (source, build, watch), `[capabilities]` (one `prism/capabilities/1` set inline, or `file` and `set` naming a capability file) and `[variables]` (a literal, `env(NAME)`, or `{ value, secret }`), with per-target overlays `prism.browser.toml` and `prism.node.toml` merged in (tables key by key, other values replace). Schema `prism/manifest/1` and types in `@prism-code/spec`. A secret written as a literal, or any string shaped like a credential, is a lint error (`manifest.secret`); `env(NAME)` of an unset name throws `manifest.env`. `prism-code manifest [<dir>] [--target browser|node] [--json]`, `parseManifest`, `validateManifest`, `lintManifest`, `mergeOverlay`, `manifestCapabilities`, `resolveVariables`, `parseToml` (a strict, dependency-free TOML subset) and `readManifest` in `prism-code/node`. The manifest reference page is now generated from the schema.
- The static world-within-policy check (#283, `docs/proposals/283-world-within-policy.md`, experimental): the imports of the world a holo's contract names are compared with the granted capability set before the guest is compiled. `@prism-code/verify` reports a world that imports a capability kind the set grants none of as `world.capabilities` (`PP5602`, withholds P3, fails the default policy at every level), takes the grant as `policy.capabilities`, and exports `worldPolicy(contract, set)`. The runtime refuses such a holo at load with `CapabilityDeniedError` (`world.capabilities`) and reports `app.world` (`within`, `pure`, `effects`); `holo.experimental_verify()` judges the set the holo was loaded with. A world with no clock, random, socket, filesystem or unknown import is pure, and `inspect` prints `world.pure` and `world.effects`. `hologram:guest/core-wasm@1` imports nothing, so every existing holo is within its grant and pure.
- `prism-code init` and `npm create prism-code` (#281, experimental): scaffold a project from a template that is a byte-for-byte copy of a reviewed fixture (`text-request`, from `tests/fixtures/holo/ho-11-text-application`: a language-1.2 text application with its lexicon, Lean workspace and `lexlean.lock`) plus a generated `prism.toml` that grants nothing. `--sdk-image NAME@sha256:DIGEST` binds the project: it copies the image's `standards.lock` and writes `prismpm.lock` with `prismpm update --toolchain` in that image. No SDK release exists yet, so there is no default image. `create-prism-code` (new package, not yet published) runs the same code; `create-prism` on npm is an unrelated package. `scripts/sync-templates.mjs --check` keeps templates equal to their fixtures, and the manual `init end to end` workflow times `npm create prism-code` to `prism-code check` against the issue's two minutes.
- `prism-code check <holo> [--policy <file>] [--json]` (#270, experimental): judges a holo against a policy and prints its `prism/verdict/1` with the level, the policy result and every reason (each named by its title, such as `ProofMismatch`); exits 0 when the policy passes, 1 when it fails and 2 when no verdict was reached (not a holo, an unreadable policy, an unknown format revision), and with `--json` prints exactly one canonical verdict on 0 and 1 and nothing on 2. The policy file holds `name`, `minimum`, `digests` and `world` and is never read from the holo. A holo that carries an attestation section exits 2 until #267's wire model change adds the format revision that admits it. From P2 up the text form prints what the check trusts the signer for. `@prism-code/verify` gains the eight `prism/proof/v1` statement checks (`src/statements.mjs`, PP5501 to PP5507), which `verify` joins when that revision lands.
- `prism-code build --check` runs `prismpm check` in the SDK image: it validates the model and writes nothing.
- CLI plugins in `prism-code` (#293, experimental): an executable `prism-<name>` on the PATH runs as `prism-code <name>` (and as `prism <name>` after the rename), with arguments and exit code passed through; built-in verbs always win, the first PATH directory wins, and Windows resolves by `PATHEXT` and quotes `.cmd` arguments so npm shims work. A plugin describes itself with `prism-cli-plugin-metadata` and is listed under its own Plugins heading in `--help`, or as invalid and never run. Error hooks, after Docker's `error-hooks` (Engine 29.3.0): when a verb a plugin names in `errorHooks` exits non-zero, its `prism-cli-plugin-hooks` reply is printed under What's next; `PRISM_CODE_NO_HOOKS=1` turns them off. The first-party plugin `prism-doctor` ships as a second binary of the package: `prism-code doctor` checks Node.js, Docker, `./prismpm.lock` and the sigstore packages, and its hook suggests it when a Docker verb exits 64 or 69.
- `prism-code push <holo> <reference>` and `prism-code pull <reference> [<out.holo>]` (#292, `docs/proposals/292-push-pull-oci.md`, experimental): move a holo and its attestations to and from any OCI Distribution 1.1 registry, with a dependency-free client over `fetch`, or a local OCI image layout (`--store <dir>` or `dir://`), usable as the backing store of #349. The holo is one layer of a deterministic manifest (media type `application/vnd.uor.prism.holo.v1`, BLAKE3 in annotations beside the `sha256` digest, ADR-015), so one file has one digest on every registry. Each attestation line becomes an OCI 1.1 referrer with the same bytes, in cosign's layout; `--key` or `--keyless` also signs a statement per predicate that names the manifest, so `cosign verify-attestation` passes on the pushed reference and `oras discover` lists them. A registry without the referrers API uses the spec's tag schema. `pull` writes nothing until the digests, the archive, the BLAKE3 annotations, the verdict of `check` under `--policy`, every statement subject and an optional signer policy (the flags of `verify-attestation`) have passed. `registry/repo@blake3:<fingerprint>` addresses a holo by its fingerprint through a `blake3-<fingerprint>` tag and the bytes are verified. Credentials come from Docker's config, or `GHCR_TOKEN` or `GITHUB_TOKEN` for `ghcr.io`. New typed errors: `RegistryError`, `RegistryAuthError`, `ReferrersUnsupportedError`, `ManifestNotFoundError`, `DigestMismatchError`, `PullVerificationError`, `ReferenceInvalidError`. `@prism-code/spec` gains `OCI`.
- Provider services in `prism.toml` (#294, `docs/proposals/294-provider-services.md`, experimental), after Docker Compose's: a table under `[capabilities]` declares `provider = { type, options }`, and `prism-code providers up|down [<dir>] [--target browser|node] [--json]` or `resolveProviders` and `releaseProviders` in `prism-code/node` run `prism-provider-<type>` from the PATH with the options as flags, and produce the `setenv` key/values of its JSON Lines reply as `<NAME>_<VAR>`. Deny by default holds twice: `prism/capabilities/1` gains the kind `providers` (`allow-providers`, `deny-providers`), checked for every declaration before any provider starts, and a returned variable is produced only when the `variables` kind allows it, otherwise it is withheld and reported by name. Failures are `CapabilityDeniedError` (`capabilities.providers`), `ProviderNotFoundError`, `ProviderReplyError` and `ProviderFailedError`, and none quotes a reply line. `prism-provider-kv`, a local key-value store kept as one JSON file, ships as a package binary and is the reference provider. `@prism-code/verify` accepts the new set members. The plugin scan now skips names starting with `provider-`. Nothing inside a holo can read these variables yet, because the guest world imports nothing and `prism-code run` does not read `prism.toml`.
- `prism-code export <name@sha256:digest> [--out <dir> | --tar <file>]` (#290, experimental): writes the six-file browser export of a release verified in `.prism/oci`, or one deterministic ustar tarball of it, with the holo's attestation bundles copied byte for byte to `<name>.attestations.jsonl` beside the output (buildx's `local` and `tar` exporters); every file is read from its stored release blob, checked against its layer and its build manifest row, written and read back, and a difference is the new `ExportMismatchError` (`export_mismatch`, exit 2) with the export removed; `--json` prints the `prismpm/browser-export/1` receipt. `experimental_exportBrowser` and `experimental_checkExport` in `prism-code/node`. The shared Action's Pages closure check (`action/pages-closure.mjs`) now reads the release and checks the exported directory through the same module, so it also requires the exact six-file profile, and its container mounts the Action's checkout read-only instead of only `action/`.
- Runtime middleware in `prism-code` (#295, experimental, guide `docs/site/guides/write-a-middleware.md`): `Application.experimental_middleware` is a stack of named, tagged middleware over the four steps the runtime performs, `verify`, `instantiate`, `dispatch` and `record`, ordered by step, by `priority` and by `addRelativeTo` before or after a named middleware, with `remove`, `removeByTag`, `override`, `clone` and `use(pluggable)` after the AWS SDK for JavaScript v3 stack. Each step wraps one operation of its own, so `instantiate` is where a capability check can link imports. A middleware that throws anything but a `PrismError` raises the new `MiddlewareError` (`middleware_failed`); stack misuse fails with `middleware.step`, `middleware.name`, `middleware.relative` or `middleware.shape`. Tracing ships as the first middleware: `experimental_tracing({ tracer })` opens one OpenTelemetry span per step, `prism.<step>`, from a tracer the caller passes, so the package still has no dependencies. `runGuest` is unchanged.

### Breaking Changes
- `prism-code run` gates on `check` (#282, `docs/proposals/282-run-gated-on-check.md`, experimental, breaking): the holo is judged against the policy (`--policy`, default P2) with the capability set it will run under before it is instantiated. A failing verdict refuses with exit 1 and prints the verdict; no verdict refuses with exit 2. `--allow-unverified` runs it anyway with a warning on every start and is never the default. Every holo is P0 today, so `run` without a policy that accepts P0 or the flag now refuses. A policy's new `effects` member lists the impure effects the world may import; `[]` is the pure-world policy, reported as `policy.effects`.
- A guest that declares an import now fails to load with `CapabilityDeniedError` (`capability_denied`, check `capabilities.import`) instead of `PrismCodeError` `core.imports` (#279); the `prism-code` exit code stays 2.
- `prism-code inspect` on a `.holo` prints the human inspection instead of the 0.2.0 JSON summary, and `--json` prints `prismpm/holo-inspection/1`. A closure directory keeps the 0.2.0 summary.
- `prism-code check <holo>` judges the holo and returns a verdict instead of running `prismpm check` in the SDK image; the Docker-backed check is now `prism-code build --check` (#270).

### Bugs Fixed
- `prism-code attest --key` writes an empty DSSE `keyid`, so `cosign verify-blob-attestation` accepts the bundle (#292): cosign skips a signature whose `keyid` is not its own, and the key's hash there made such a bundle verify nowhere but in `prism-code`. The hash stays in `verificationMaterial.publicKey.hint`, and bundles already written still verify in `prism-code`.
- Keyless `prism-code attest` no longer fails intermittently with `(409) an equivalent entry already exists` from the public Rekor log. It waits 30 s for each Sigstore service instead of 5 s, so a slow answer is not re-sent, and when a re-sent entry is still refused as a duplicate it signs once more. The unused first entry stays in the log.

### Other Changes
- `prism-code check` without a holo, the 0.2.0 spelling of `build --check` (#270). It still runs `prismpm check` in the SDK image and prints a warning; it is removed in 0.4.0. Migration: replace `prism-code check [args]` with `prism-code build --check [args]`.

## [0.2.0] - 2026-10-23

### Features Added
- `load` opens a holo from bytes, a `Blob`, a path or a URL, and checks its digest footer and every section label.
- `dispatch` sends one request to the program on a fresh instance and returns the response bytes.
- `acceptance` replays every example the holo carries and reports how many passed.
- `prism-code run` serves a holo, `prism-code vectors` replays its examples, and `prism-code inspect` prints what it says about itself.
- `prism-code check` and `prism-code build` run the build inside the toolchain image pinned by `prismpm.lock`. Docker is required.

### Breaking Changes
None.

### Bugs Fixed
None recorded.

### Other Changes
- The 0.1.0 canonicalization API moved to `prism-code/canonical`, with deprecated top-level re-exports.
