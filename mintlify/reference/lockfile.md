---
title: Lockfile reference
description: Every field of the lockfile, from the schema the spec package publishes.
available_in: "0.5"
---

<Note>This page describes Prism 0.5, which has not shipped. [Release status](/reference/release-status) says what works today.</Note>


Source: `@prism-code/spec` 2026-10-23, `schemas/documents/sdk-lock-v1.schema.json`, `schemas/documents/sdk-lock-v2.schema.json`, `schemas/documents/sdk-lock-v3.schema.json`.

The lockfile is a JSON document whose `schema` member names its version.

## `prismpm/sdk-lock/3`

Schema: `https://schemas.uor.foundation/prismpm/sdk-lock/3`, file `schemas/documents/sdk-lock-v3.schema.json`.

| Field                                            | Type           | Required | Constraint                                                                                                                                                       |
| ------------------------------------------------ | -------------- | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `authoring`                                      | object         | no       | no other members                                                                                                                                                 |
| `authoring.agent`                                | object         | yes      | no other members                                                                                                                                                 |
| `authoring.agent.adapter`                        | string         | yes      | 1 to 64 characters                                                                                                                                               |
| `authoring.agent.model`                          | string         | yes      | 1 to 128 characters                                                                                                                                              |
| `authoring.model_tree`                           | object         | yes      | no other members                                                                                                                                                 |
| `authoring.model_tree.blake3`                    | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `authoring.spec`                                 | object         | yes      | no other members                                                                                                                                                 |
| `authoring.spec.blake3`                          | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs`                                         | object         | yes      | no other members                                                                                                                                                 |
| `inputs.generation`                              | object         | yes      | no other members                                                                                                                                                 |
| `inputs.generation.application_generator_sha256` | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs.generation.library_generator_sha256`     | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs.model`                                   | object         | yes      | no other members                                                                                                                                                 |
| `inputs.model.blake3`                            | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs.model.sha256`                            | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs.spec`                                    | object         | yes      | no other members                                                                                                                                                 |
| `inputs.spec.basis`                              | string         | yes      | one of `"model-sources"`, `"prism-toml"`                                                                                                                         |
| `inputs.spec.blake3`                             | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs.toolchain`                               | object         | yes      | no other members                                                                                                                                                 |
| `inputs.toolchain.lean`                          | string         | yes      | matches `^v[0-9]+.[0-9]+.[0-9]+(-[0-9A-Za-z.-]+)?$`; 5 to 64 characters                                                                                          |
| `inputs.toolchain.lexlean`                       | string         | yes      | matches `^[0-9]+.[0-9]+.[0-9]+(-[0-9A-Za-z.-]+)?$`; 5 to 64 characters                                                                                           |
| `inputs.toolchain.prismpm`                       | string         | yes      | matches `^[0-9]+.[0-9]+.[0-9]+(-[0-9A-Za-z.-]+)?$`; 5 to 64 characters                                                                                           |
| `inputs.toolchain.rustc`                         | string         | yes      | matches `^[0-9]+.[0-9]+.[0-9]+(-[0-9A-Za-z.-]+)?$`; 5 to 64 characters                                                                                           |
| `inputs.toolchain.wasm_bindgen`                  | string         | yes      | matches `^[0-9]+.[0-9]+.[0-9]+(-[0-9A-Za-z.-]+)?$`; 5 to 64 characters                                                                                           |
| `inputs.world`                                   | one of 2 forms | yes      |                                                                                                                                                                  |
| `inputs.world (form 1)`                          | null           | yes      |                                                                                                                                                                  |
| `inputs.world (form 2)`                          | object         | yes      | no other members                                                                                                                                                 |
| `inputs.world (form 2).blake3`                   | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `inputs.world (form 2).contract`                 | string         | yes      | one of `"hologram:guest/core-wasm@1"`                                                                                                                            |
| `inputs.world (form 2).sha256`                   | string         | yes      | matches `^[0-9a-f]{64}$`                                                                                                                                         |
| `platforms`                                      | array          | yes      | exactly 2 items; unique items                                                                                                                                    |
| `platforms[]`                                    | object         | yes      | no other members                                                                                                                                                 |
| `platforms[].inventory`                          | array          | yes      | 1 to 8192 items; unique items                                                                                                                                    |
| `platforms[].inventory[]`                        | object         | yes      | no other members                                                                                                                                                 |
| `platforms[].inventory[].digest`                 | string         | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `platforms[].inventory[].id`                     | string         | yes      | 1 to 128 characters                                                                                                                                              |
| `platforms[].inventory[].kind`                   | string         | yes      | one of `"binary"`, `"crate"`, `"image"`, `"adapter"`, `"oracle"`, `"schema"`, `"workflow"`, `"base-image"`, `"dependency-lock"`, `"trust-root"`, `"test-corpus"` |
| `platforms[].inventory[].version`                | string         | yes      | 1 to 128 characters                                                                                                                                              |
| `platforms[].inventory_digest`                   | string         | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `platforms[].manifest_digest`                    | string         | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `platforms[].platform`                           | string         | yes      | one of `"linux/amd64"`, `"linux/arm64"`                                                                                                                          |
| `platforms[].inventory_document`                 | string         | yes      | 1 to 8388608 characters                                                                                                                                          |
| `schema`                                         | string         | yes      | = `"prismpm/sdk-lock/3"`                                                                                                                                         |
| `sdk_image`                                      | string         | yes      | matches `^[a-z0-9.-]+(?::[0-9]{1,5})?/[a-z0-9./_-]+@sha256:[0-9a-f]{64}$`                                                                                        |
| `sdk_index`                                      | string         | yes      | 1 to 1048576 characters                                                                                                                                          |
| `sdk_version`                                    | string         | yes      | = `"0.3.0"`                                                                                                                                                      |
| `standards_lock`                                 | string         | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |

## `prismpm/sdk-lock/2`

Schema: `https://schemas.uor.foundation/prismpm/sdk-lock/2`, file `schemas/documents/sdk-lock-v2.schema.json`.

| Field                             | Type   | Required | Constraint                                                                                                                                                       |
| --------------------------------- | ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `platforms`                       | array  | yes      | exactly 2 items; unique items                                                                                                                                    |
| `platforms[]`                     | object | yes      | no other members                                                                                                                                                 |
| `platforms[].inventory`           | array  | yes      | 1 to 8192 items; unique items                                                                                                                                    |
| `platforms[].inventory[]`         | object | yes      | no other members                                                                                                                                                 |
| `platforms[].inventory[].digest`  | string | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `platforms[].inventory[].id`      | string | yes      | 1 to 128 characters                                                                                                                                              |
| `platforms[].inventory[].kind`    | string | yes      | one of `"binary"`, `"crate"`, `"image"`, `"adapter"`, `"oracle"`, `"schema"`, `"workflow"`, `"base-image"`, `"dependency-lock"`, `"trust-root"`, `"test-corpus"` |
| `platforms[].inventory[].version` | string | yes      | 1 to 128 characters                                                                                                                                              |
| `platforms[].inventory_digest`    | string | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `platforms[].manifest_digest`     | string | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `platforms[].platform`            | string | yes      | one of `"linux/amd64"`, `"linux/arm64"`                                                                                                                          |
| `platforms[].inventory_document`  | string | yes      | 1 to 8388608 characters                                                                                                                                          |
| `schema`                          | string | yes      | = `"prismpm/sdk-lock/2"`                                                                                                                                         |
| `sdk_image`                       | string | yes      | matches `^[a-z0-9.-]+(?::[0-9]{1,5})?/[a-z0-9./_-]+@sha256:[0-9a-f]{64}$`                                                                                        |
| `sdk_index`                       | string | yes      | 1 to 1048576 characters                                                                                                                                          |
| `sdk_version`                     | string | yes      | = `"0.3.0"`                                                                                                                                                      |
| `standards_lock`                  | string | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |

## `prismpm/sdk-lock/1`

Schema: `https://schemas.uor.foundation/prismpm/sdk-lock/1`, file `schemas/documents/sdk-lock-v1.schema.json`.

| Field                 | Type   | Required | Constraint                                                                                                                                                       |
| --------------------- | ------ | -------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `inventory`           | array  | yes      | 1 to 8192 items; unique items                                                                                                                                    |
| `inventory[]`         | object | yes      | no other members                                                                                                                                                 |
| `inventory[].digest`  | string | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |
| `inventory[].id`      | string | yes      | 1 to 128 characters                                                                                                                                              |
| `inventory[].kind`    | string | yes      | one of `"binary"`, `"crate"`, `"image"`, `"adapter"`, `"oracle"`, `"schema"`, `"workflow"`, `"base-image"`, `"dependency-lock"`, `"trust-root"`, `"test-corpus"` |
| `inventory[].version` | string | yes      | 1 to 128 characters                                                                                                                                              |
| `sdk_image`           | string | yes      | matches `^[a-z0-9.-]+(?::[0-9]{1,5})?/[a-z0-9./_-]+@sha256:[0-9a-f]{64}$`                                                                                        |
| `sdk_version`         | string | yes      | = `"0.3.0"`                                                                                                                                                      |
| `schema`              | string | yes      | = `"prismpm/sdk-lock/1"`                                                                                                                                         |
| `standards_lock`      | string | yes      | matches `^sha256:[0-9a-f]{64}$`                                                                                                                                  |

## Next steps

- [Manifest reference](/reference/manifest)
- [Holo format](/reference/holo-format)
- [CLI reference](/reference/cli)

Generated from @prism-code/spec 2026-10-23 at 25c5b38fbccf1d5461fd164ff6ce100b85f31d9d.
