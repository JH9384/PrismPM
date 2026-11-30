#!/usr/bin/env node
/**
 * prism-code — command line.
 *
 *   prism-code run [<project>] [<input>]              build the project when its model changed, then run what was built
 *   prism-code run <app.holo> [--policy F] [--allow-unverified] [--capabilities <file>] [--capability-set <name>] [--port N] [--host H]
 *                                                     check the holo (#282), then serve the view and the intent endpoint
 *   prism-code run <app.holo> <input> | --input <text> [--rm] [--policy F] ...
 *                                                     one run as a container (#348): print its output and exit with its code
 *   prism-code rm <container>...                      remove containers
 *   prism-code vectors <app.holo | closure-dir>       replay the acceptance vectors
 *   prism-code record <app.holo | closure-dir> [--output <file>]
 *                                                     write the acceptance vectors as a recording
 *   prism-code replay <recording | dir>... --image <app.holo> [--statement <file>] [--json]
 *                                                     re-execute histories against a build; a divergence exits 1
 *   prism-code init [<dir>] [--name N] [--no-skill] [--force]
 *                                                     start a Prism app: a starter model and the Prism skill, in this folder
 *   prism-code manifest [<dir>] [--target browser|node] [--json]
 *                                                     check and lint prism.toml, with its overlay merged
 *   prism-code providers <up|down> [<dir>] [--target browser|node] [--json]
 *                                                     run the providers prism.toml declares (experimental)
 *   prism-code inspect <app.holo> [--json] [--format <path>]
 *                                                     print what the holo says about itself, without running it
 *   prism-code attest <app.holo> --predicate <file> --type <uri> [--key <private.pem>]
 *                                                     sign a statement into the holo's attestation section
 *   prism-code attest <app.holo> --unsigned [--statement <file>]
 *                                                     sign the statements prismpm build and verify wrote
 *   prism-code verify-attestation <app.holo> ...      check the signatures of those statements
 *   prism-code export <NAME@sha256:DIGEST> [--out <dir> | --tar <file>]
 *                                                     write a verified release's six-file browser export
 *   prism-code generate <app.holo> --out <dir>        write bindings and a typed client from the world
 *   prism-code publish-model <app.holo> --project <dir> --out <dir>
 *                                                     write the holo's model beside its page, with a record of both
 *   prism-code check [<dir>] [--project <dir>] [--json]
 *                                                     check the model and prove every theorem, in this process
 *   prism-code check <app.holo> [--policy <file>] [--json]
 *                                                     judge the holo against a policy and print its verdict
 *   prism-code dev [<dir>] [--port N] [--no-open] [--policy <file>] [--build <command>] [--image <path>]
 *                                                     watch the project, rebuild and re-check on every change, serve the local studio
 *   prism-code edit [<dir>] [--port N] [--no-open] [--project <dir>]
 *                                                     run the app and change its page on screen or in code, each change a sealed version
 *   prism-code push <app.holo> <reference>            put the holo and its attestations in a registry or a local store,
 *                                                     or, to ipfs or github:<owner>/<repo>, share it with one link anyone opens
 *   prism-code pull <reference> [<out.holo>]          fetch a holo, verify it, then write it
 *   prism-code build [<dir>] [--out <dir>] [--no-sources] [--json]  check, then write the app, in this process
 *   prism-code verify <app.holo | dir> [--json]      replay every acceptance vector and prove the holo again; for a project, check it again first
 *   prism-code skill --out <dir>                     copy the Prism skill into a project folder
 *   prism-code design [<dir>] [--json]               the design system an app's page is built from, with its theme
 *   prism-code <plugin> [args]                        run prism-<plugin> from the PATH (experimental)
 *
 * Exit codes: 0 ok or the policy passed, 1 vectors failed, a replay diverged,
 * an attestation did not verify or the policy failed, 2 a replay could not be
 * carried out, artifact refused (a guest import no
 * capability set grants, a world outside the grant, a manifest that fails
 * its checks, or a provider that failed, included), no verdict, or an export that
 * differs from its build manifest, 3 signing failed or the sigstore
 * packages are missing, 10 to 13 a typed error from a run, 64 usage, 70
 * something untyped, otherwise the plugin's code. The model verbs (check,
 * build, verify) exit 0, 1 or 2, as src/model-cli.mjs says. `EXIT_CODES` in src/errors.mjs is the table for typed errors.
 * `push` and `pull` exit 1 when a digest or the holo fails, 2 when the registry
 * gives no answer (#292).
 *
 * Every verb runs in this process. None starts another program for a build,
 * and nothing about a model is sent anywhere.
 */
import { readFile, stat } from 'node:fs/promises';
import { existsSync, statSync } from 'node:fs';
import { basename, dirname, join, resolve } from 'node:path';
import { createRequire } from 'node:module';
import { lexleanProjectDir } from '../src/tiers.mjs';
import { createPrism } from '../src/index.mjs';
import { fromFile, serve, readManifest, fileContainerStore, resolveProviders, releaseProviders } from '../src/node.mjs';
import { replayFiles, recordingApplication, writeHistory, formatReplay, replayJson } from '../src/replay-cli.mjs';
import { PrismCodeError, PrismError, VerificationError, errorFromVerdict, exitCodeFor } from '../src/errors.mjs';
import { unverifiedWarning } from '../src/containers.mjs';
import { ASSURANCE } from '../src/vendor/verify.mjs';
import { inspect, formatInspection, select } from '../src/inspect.mjs';
import { manifestProviders } from '../src/manifest.mjs';
import { canonicalJson } from '../src/archive.mjs';
import { resolveAliases } from '../src/developer-view.mjs';
import { GROUPS, MODULE_ALIASES, TOP_LEVEL, groupUsage, groupVerb, moduleOf } from '../src/cli/index.mjs';
import { generate, WRITERS } from '../src/generate/index.mjs';
import { check, pinnedPolicy, readPolicy, formatVerdict, verdictJson, exitCodeOf, EXIT as CHECK_EXIT } from '../src/check.mjs';
import { discover, errorHookMessages, listPlugins, pluginHelp, readMetadata, runPlugin } from '../src/plugins.mjs';

const require = createRequire(import.meta.url);
const { version } = require('../package.json');

const USAGE = `prism-code ${version}

Usage:
  prism-code run [<project>] [<input> | --input <text>] [--rm] [--port N] [--host H] [--watch | --no-watch] [--no-open]
                                                    in a project, or given its folder: build it when the model changed,
                                                    proving every theorem and replaying every vector in this process,
                                                    then run exactly the holo that build wrote, pinned by its digest,
                                                    and open it in the browser on a terminal (--no-open: do not).
                                                    served, a project is watched: every save, on disk or in the IDE
                                                    beside the app, is built again, reusing what did not change, and
                                                    every open page opens the new holo (--no-watch: build it once)
  prism-code run <app.holo> [--policy <file>] [--capabilities <file>] [--capability-set <name>] [--record <file>] [--port N] [--host H]
                                                    check the holo, then serve its view; POST /_hologram/intent
                                                    dispatches. A holo that fails check is refused (exit 1, 2 for
                                                    no verdict) unless --allow-unverified, which warns every start.
                                                    With no --policy, a holo the default policy refuses that carries
                                                    its proof record is proved again here, its vectors replayed, and
                                                    then run: whoever runs it re-checks it, and no signature is needed
  prism-code run <app.holo> <input> [--rm] [--policy <file>] [--allow-unverified] [--capabilities <file>] [--capability-set <name>]
  prism-code run <app.holo> --input <text> [--rm] ...
                                                    one run as a container: check the holo, dispatch the input, print
                                                    the output, exit with the container's code; --rm removes it on exit
  prism-code rm <container>...                      remove exited containers
  prism-code vectors <app.holo | closure-dir> [--allow-unverified] [--json]
                                                    replay every acceptance vector through the guest, each on a fresh
                                                    instance; an altered holo is refused, and with --allow-unverified exits 1
                                                    after replaying. --json prints one report with a row for each vector
  prism-code record <app.holo | closure-dir> [--output <file>]
                                                    write the acceptance vectors as a recording, the holo's first
  prism-code replay <recording | dir>... --image <app.holo | closure-dir> [--statement <file>] [--json]
                                                    re-execute recordings against this build and compare every
                                                    outcome: exit 0 unchanged, 1 diverged, 2 could not replay
  prism-code init [<dir>] [--name <name>] [--no-skill] [--force]
                                                    start a Prism app, the one command it begins with: npx prism-code@latest init.
                                                    Writes the canonical template, UOR-Foundation/template, which this package
                                                    carries and admits by BLAKE3 label, prism.toml naming the app, and the Prism
                                                    skill for an agent, all inside the folder. A folder that holds a model keeps
                                                    it and gets only the skill. Nothing outside the folder is written or
                                                    configured, and nothing is fetched. npm create prism-code runs the same command
  prism-code manifest [<dir>] [--target <browser|node>] [--json]
                                                    check and lint prism.toml, with prism.<target>.toml merged;
                                                    a secret written as a literal is an error
  prism-code providers <up|down> [<dir>] [--target <browser|node>] [--json]
                                                    run the prism-provider-<type> each capability declares;
                                                    the capability set must allow the type and each variable
  prism-code inspect <app.holo> [--json] [--format <path>]
                                                    print sections, digests, manifest, model, world and
                                                    attestations without running the guest
  prism-code inspect <container> [--json] [--format <path>]
                                                    print a container's state, exit code, image digest and output
  prism-code attest <app.holo> --predicate <file> --type <uri> [--subject <s>]... [--key <private.pem>] [--output <file>]
                                                    sign an in-toto statement into the holo; keyless unless --key
  prism-code attest <app.holo> [--unsigned] [--statement <file>] [--key <private.pem>] [--output <file>]
                                                    sign what prismpm wrote: --unsigned the holo's unsigned statements
                                                    in place, --statement a whole statement such as the verified
                                                    directory's proof-statement.json; keyless unless --key
  prism-code verify-attestation <app.holo> --certificate-identity <id> --certificate-oidc-issuer <url>
  prism-code verify-attestation <app.holo> --key <public.pem>
                                                    check the holo's attestations against a signer policy;
                                                    --certificate-identity-regexp <re> in place of the exact id,
                                                    --type <uri> to check one predicate type, --json for the result
  prism-code export <NAME@sha256:DIGEST> [--out <dir> | --tar <file>] [--project <dir>] [--json]
                                                    write the six-file browser export of a verified release in
                                                    <project>/.prism/oci, or one tarball, with the holo's
                                                    attestations beside it; every byte is checked against
                                                    the build manifest
  prism-code publish-model <app.holo> --project <dir> --out <dir> [--json]
                                                    write the LexLean model in --project into <out>/model, with
                                                    <out>/app.holo.json naming the holo and the model identity
                                                    the holo gives, so the model can be opened beside the app
  prism-code generate <app.holo> --out <dir> [--lang <language>]
                                                    write bindings and a typed client (js, rust or python;
                                                    js by default) from the holo's WIT world and model into
                                                    <dir>; writes nothing when nothing changed
  prism-code check <app.holo> [--policy <file>] [--json]
                                                    judge the holo against a policy and print its verdict:
                                                    exit 0 passed, 1 failed, 2 no verdict
  prism-code dev [<dir>] [--port <n>] [--no-open] [--policy <file>] [--build <command>] [--image <path>]
                                                    watch the project, rebuild and re-check on every change, and
                                                    serve the local studio at http://localhost:4100: tabs Check, Replay
  prism-code edit [<dir>] [--port <n>] [--no-open] [--project <dir>]
                                                    run the app at http://127.0.0.1:4110 and change its page where
                                                    it is, on screen or in code: every change is written to view/,
                                                    kept as a version and sealed into the holo a build writes
  prism-code push [<app.holo | dir://store:tag>] <reference> [--key <private.pem> | --keyless] [--store <dir>]
                                                    put the holo in an OCI registry or a local store, each attestation
                                                    a referrer; a signer also signs a statement naming the manifest;
                                                    with no holo, the image of that name in the local image store
  prism-code push [<app.holo>] ipfs                share the holo on IPFS: add it, with the model's proofs beside it, to
                                                    the IPFS node at PRISM_IPFS_API (default this machine's kubo) as one
                                                    store named by BLAKE3 label, read it back through a gateway, and
                                                    print holo://blake3:<hex>?from=ipfs:<cid> and the link that opens it
                                                    in its holospace; with no holo, in a project: build it first
  prism-code push [<app.holo>] github:<owner>/<repo>[@<branch>]
                                                    publish the holo to a public GitHub repository, named by its BLAKE3
                                                    label, read it back, and print one link that opens it in any
                                                    browser, which takes the bytes only if they are that label; with no
                                                    holo, in a project: build it and publish what the build wrote.
                                                    The model's proofs go beside it, by the model's key, and the holo
                                                    link holo://blake3:<hex>?from=github:<owner>/<repo> is printed
  prism-code run <owner>/<repository>               run the app the Prism registry lists under that name, by its label
  prism-code run holo://blake3:<hex>[?from=<store>] check the holo a holo link names, from the stores it names and those
                                                    this machine knows, taken only if it is that label, then run it
  prism-code pull <reference> [<out.holo> | dir://store:tag] [--policy <file>] [--store <dir>]
                                                    fetch a holo and write it only after it verifies: digests, archive,
                                                    verdict, attestations; the verify-attestation flags add a signer policy;
                                                    a verified holo is also kept in the local image store
  prism-code lock [<dir>] [--project <dir>] [--check] [--toolchain] [--json]
                                                    write the project's lexlean.lock again after lexlean.toml, a workspace
                                                    file or a lexicon of its own changed. LexLean, as WebAssembly, checks
                                                    the lock byte for byte before it is written; --check only says whether
                                                    the lock is current, and exits 1 when it is not
                                                    --toolchain moves the project to the Lean toolchain of the template this
                                                    package carries: lexlean.toml, lean-toolchain and the lock, written only
                                                    when LexLean accepts them
  prism-code check [<dir>] [--project <dir>] [--json]
                                                    check the project: prism.toml, then LexLean as WebAssembly checks
                                                    the model, then Lean's kernel, as WebAssembly, proves every theorem.
                                                    All in this process; writes nothing. Exit 0 passed, 1 a theorem is not
                                                    proved or the template contract is broken, 2 the manifest or the model
                                                    does not check
  prism-code eval [<request>...] [--project <dir>] [--vectors] [--as-vector] [--json]
                                                    what the model on disk answers each request, before anything is
                                                    built: LexLean as WebAssembly reads the model and its own program
                                                    runs each request on a fresh instance. --vectors also runs every
                                                    acceptance vector the model states and says which it no longer
                                                    answers as stated. --as-vector prints each answer as the acceptance
                                                    vector to paste into the model once you agree with it.
                                                    Proves nothing, writes nothing. Exit 0 every
                                                    answer came, 1 a request faulted or a vector differs, 2 the model
                                                    does not check
  prism-code brief [<dir>] [--print] [--json]       write BRIEF.md from the registers and model/brief.toml: the thesis,
                                                    each guarantee marked proved, stated or open, each refusal, each
                                                    limit with its examples below, at and above it, the facts the page
                                                    never holds, and each defect with what caught it when last run
  prism-code defects [<dir>] [--json]               plant each defect model/brief.toml names in a copy of the workspace,
                                                    run check and every stated example there, and require the model to
                                                    refuse it; exit 1 when one is missed: that guarantee does not bite
  prism-code build [<dir>] [--project <dir>] [--out <dir>] [--no-sources] [--json]
                                                    check, then write the app under .prism/build with nothing compiled,
                                                    and replay its acceptance vectors; --out also copies it there.
                                                    The holo carries the model's semantic snapshot, its sources and the
                                                    record of its proof; --no-sources leaves the sources out.
                                                    --check stops after the check
  prism-code verify <app.holo | dir> [--project <dir>] [--policy <file>] [--json]
                                                    a holo: its digests, its world within the grant, and every acceptance
                                                    vector on a fresh instance; then Lean's kernel proves its snapshot's
                                                    theorems again and LexLean reads its sources again, from the holo
                                                    alone. The report says each apart: sealed, vectors, reproved, sources. A project: check it again, then the same
                                                    for what build wrote, which must be the build of the model on disk
  prism-code design [<dir>] [--json]                the design system an app's page is built from: its theme's tokens,
                                                    every component with its variants, states and an example, the
                                                    utilities, and what check refuses; --json prints prism.design/1
  prism-code skill --out <dir>                      copy the Prism skill, SKILL.md and its references, into <dir>;
                                                    reads only this package and reaches no network
  prism-code skill verify [<dir>]                   judge an installed skill again: its SKILL.md has the label prism-code
                                                    pins, every command it names ships, it holds no network, secret or
                                                    executable, and Lean's kernel proves the skill gate's theorems here
${groupUsage()}
The singular spellings name the same groups: prism-code container ls, image ls, volume ls
  prism-code <plugin> [args]                        run prism-<plugin> from the PATH; a built-in verb always wins
  prism-code --version | --help
  prism-code version --json                         the version, and the BLAKE3 label of the package that is running:
                                                    each file's label, listed in path order, labelled; check it against
                                                    the label published for that version away from npm

Options for inspect:  --json                       the whole inspection as canonical JSON
                      --format <path>              one value, by dotted path: sections[0].digest.sha256
Options for attest:   --subject <s>                a role (guest, view, model, capabilities) or a blob label (blake3:...), default guest;
                                                   repeatable; name=<s> renames it in the statement
                      --signing-config <file>      a Sigstore signing configuration (a private instance); default is the public one
                      keyless signing takes its OIDC token from GitHub Actions (permission id-token: write) or SIGSTORE_ID_TOKEN
Options for verify-attestation:
                      --trusted-root <file>        pin a trusted_root.json; default is the public instance's, fetched over TUF
                      --entries <n>, --timestamps <n>
                                                   least verified log entries and timestamps: 1 and 1 keyless, 0 and 0 with --key
Options for replay:   --image <path>               the build to replay against
                      --statement <file>           write the prism/replay/v1 statement there, also when it diverged
                      --json                       the result as one canonical JSON object
Options for record:   --output <file>              write there instead of stdout
Options for run:      --policy <file>              the policy check judges the holo by, as for check
                      --record <file>              write every dispatch to this recording as it happens
                      --allow-unverified           run a holo that fails check, or a closure; prints a warning, never the default
                      --capabilities <file>        a prism/capabilities/1 file; without one the holo is granted nothing
                      --capability-set <name>      the set to apply, default "default"
                      --input <text>               the input of a one-shot run; the second argument is the same
                      --rm                         remove the container when it exits; one-shot runs only
Options for check:    --policy <file>              a Rego file (.rego), the name of a shipped policy (pure-only,
                                                   provenance-only), or a JSON file of name, minimum, digests,
                                                   world and effects; default: P2 or above and the world within
                                                   the grant. Exit 1 when it denies, 2 when it cannot be evaluated
                      --replay <file>              a prism/replay/v1 statement to judge with the holo; unsigned, so it
                                                   can withhold P3 and never support it
                      --key <public.pem>           trust statements signed by this key; or name a keyless signer with
                      --certificate-identity <id> (or --certificate-identity-regexp <re>) and
                      --certificate-oidc-issuer <url>, and pin --trusted-root <file>. Without a signer a signed
                                                   holo is P0: the provenance statement supports P1, the proof statement P2
                      --json                       the verdict as one canonical JSON object
                      without a holo, check judges the project's model instead
Options for push:     --key <private.pem>          sign a statement naming the manifest, per predicate in the holo, for cosign verify-attestation
                      --keyless                    the same with an OIDC token, as attest does; --signing-config for a private instance
                      --no-attestations            push only the holo's manifest; the section stays in the file
Options for pull:     --policy <file>              the policy check reads; default: P0 or above, or PRISM_MINIMUM_LEVEL
                      --key <public.pem>, --certificate-identity <id>, --certificate-identity-regexp <re>, --certificate-oidc-issuer <url>
                                                   at least one attestation must pass this signer policy, as verify-attestation
                      --type <uri>, --trusted-root <file>, --entries <n>, --timestamps <n>
                                                   narrow or pin the signer policy, as verify-attestation
Options for both:     --store <dir>                the reference is a name in this local OCI layout; dir://<dir>[:tag] says the same
                      --plain-http                 reach a registry over HTTP; a loopback registry already is
                      --json                       the result as one canonical JSON object
                      references: registry/repo[:tag], registry/repo@sha256:<hex>, registry/repo@blake3:<fingerprint> (pull);
                      credentials come from the registry logins on this machine, or GHCR_TOKEN or GITHUB_TOKEN for ghcr.io
Options for manifest: --target <browser|node>      merge prism.browser.toml or prism.node.toml over prism.toml
                      --json                       the merged manifest and the warnings as canonical JSON
Options for dev:      --port <n>                   the studio's port, default 4100; a port in use is an error, not a move
                      --no-open                    do not open the studio in a browser
                      --policy <file>              the policy the Check tab judges by, a file or a shipped name, as for check; an edit to a file re-checks
                      --build <command>            the build, in a shell; default [model].build of prism.toml, then prism-code build --update
                      --image <path>               the file the build writes; default the one the build reports
Options for providers: --target <browser|node>     merge prism.browser.toml or prism.node.toml over prism.toml
                      --json                       the result as canonical JSON, with the values; text output never prints one
Options for export:   --out <dir>                  a new directory name in the project, default export
                      --tar <file>                 a new <name>.tar in the project instead of a directory
                      --project <dir>              the project holding .prism/oci, default the current directory
                      --json                       print the prismpm/browser-export/1 receipt
Options for closures: --model <model.prism.json>   the model document (numeric-profile closures need it)
`;

// The built-in verbs are the ones the usage text names and the delegated ones, so a new verb shadows a plugin of its name.
const BUILTINS = new Set([...[...USAGE.matchAll(/^ {2}prism-code ([a-z][a-z-]*)/gm)].map((m) => m[1]), ...Object.keys(TOP_LEVEL), ...Object.keys(MODULE_ALIASES), 'help', 'version']);

function usage(message) {
  if (message) process.stderr.write(`${message}\n\n`);
  process.stderr.write(USAGE);
  return 64;
}

// Options that take a value. `--subject` also repeats, and collects into an array.
const VALUE_OPTIONS = [
  'timeout',
  'port',
  'host',
  'model',
  'format',
  'predicate',
  'type',
  'subject',
  'key',
  'output',
  'out',
  'tar',
  'project',
  'lang',
  'signing-config',
  'trusted-root',
  'certificate-identity',
  'certificate-identity-regexp',
  'certificate-oidc-issuer',
  'entries',
  'timestamps',
  'tuf-mirror-url',
  'tuf-root',
  'tuf-cache',
  'capabilities',
  'capability-set',
  'policy',
  'target',
  'image',
  'statement',
  'record',
  'replay',
  'input',
  'store',
];

function parse(argv) {
  const positional = [];
  const options = {};
  const set = (name, value) => {
    if (name === 'subject') (options.subject ??= []).push(value);
    else options[name] = value;
  };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--') {
      positional.push(...argv.slice(i + 1));
      break;
    }
    if (a.startsWith('--') && a.length > 2) {
      const eq = a.indexOf('=');
      if (eq > 0) set(a.slice(2, eq), a.slice(eq + 1));
      else if (VALUE_OPTIONS.includes(a.slice(2))) set(a.slice(2), argv[++i]);
      else options[a.slice(2)] = true;
    } else positional.push(a);
  }
  return { positional, options };
}

/** The first value option given without a value, for a usage message. */
function missingValue(options) {
  return VALUE_OPTIONS.find((name) => Object.hasOwn(options, name) && (name === 'subject' ? options.subject.some((v) => !v) : typeof options[name] !== 'string' || options[name] === ''));
}

const text = (bytes) => {
  try {
    return new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    return `0x${Buffer.from(bytes).toString('hex')}`;
  }
};

async function open(path, options) {
  return fromFile(resolve(path), {
    model: options.model ? resolve(options.model) : null,
    capabilities: options.capabilities ? resolve(options.capabilities) : null,
    capabilitySet: options['capability-set'],
    allowUnverified: options['allow-unverified'] === true,
  });
}

async function commandVectors(positional, options) {
  if (positional.length !== 1) return usage('vectors takes one artifact');
  const started = Date.now();
  const app = await open(positional[0], options);
  const result = await app.acceptance();
  const ok = result.failed.length === 0 && result.total > 0 && app.identities.verified;
  // The same report check, build and verify print, with one row for each vector replayed.
  if (options.json) {
    const failed = new Map(result.failed.map((f) => [f.index, f]));
    const vectors = app.vectors.map((v, index) => ({ index, passed: !failed.has(index), requestBytes: v.request.length, responseBytes: v.response.length }));
    const diagnostics = result.failed.map((f) => ({ code: 'vectors.failed', severity: 'error', file: positional[0], line: null, column: null, message: `Acceptance vector ${f.index} answers otherwise than the model states.`, remediation: 'Repair the rule or the example in the model, then build again.' }));
    process.stdout.write(`${JSON.stringify({ schema: 'prism/report/1', ok, command: 'vectors', durationMs: Date.now() - started, summary: { artifact: positional[0], identitiesVerified: app.identities.verified === true, vectorsPassed: result.passed, vectorsTotal: result.total }, diagnostics, vectors }, null, 2)}\n`);
    return ok ? 0 : 1;
  }
  for (const f of result.failed) {
    process.stdout.write(`vector ${f.index}: request ${JSON.stringify(text(f.request))}\n  expected ${JSON.stringify(text(f.expected))}\n  actual   ${f.actual ? JSON.stringify(text(f.actual)) : String(f.error)}\n`);
  }
  process.stdout.write(`${result.passed} of ${result.total} vectors passed (${app.kind}, ${app.name ?? 'unnamed'}${app.identities.verified ? ', identities verified' : ', identities NOT verified'})\n`);
  return ok ? 0 : 1;
}

async function commandRecord(positional, options) {
  if (positional.length !== 1) return usage('record takes one artifact');
  if (Object.hasOwn(options, 'output') && (typeof options.output !== 'string' || options.output === '')) return usage('--output takes a file');
  const app = await open(positional[0], options);
  await writeHistory(await app.history(), options.output);
  return 0;
}

const REPLAY_OPTIONS = ['image', 'statement', 'json', 'model', 'capabilities', 'capability-set'];

/** Exit 0 unchanged, 1 diverged, 2 could not replay, as for `check`. */
async function commandReplay(positional, options) {
  const unknown = Object.keys(options).find((name) => !REPLAY_OPTIONS.includes(name));
  if (unknown) return usage(`replay has no option --${unknown}`);
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  if (positional.length === 0) return usage('replay takes at least one recording');
  if (!options.image) return usage('replay takes --image <app.holo>, the build to replay against');
  let run;
  try {
    run = await replayFiles(await open(options.image, options), positional, options.statement);
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    process.stderr.write(`could not replay: ${error.check ?? error.code}: ${error.message}\n`);
    return CHECK_EXIT.NO_VERDICT;
  }
  process.stdout.write(options.json ? replayJson(run.result) : formatReplay(run));
  return run.result.divergenceCount === 0 ? CHECK_EXIT.PASSED : CHECK_EXIT.FAILED;
}

function closureSummary(app) {
  return {
    kind: app.kind,
    name: app.name,
    profile: app.profile,
    limits: app.limits,
    vectors: app.vectors.length,
    identities: app.identities,
    evidence: app.evidence,
    provenance: app.provenance,
    view: { entry: app.view.entry, files: [...app.view.files.keys()] },
  };
}

const cliContainers = () =>
  createPrism({
    store: fileContainerStore(),
    warn: (message) => process.stderr.write(`warning: ${message} (--allow-unverified)\n`),
  }).containers;

/** The container this names, or null. A name that is not an id is simply not one. */
async function findContainer(name) {
  try {
    return await cliContainers().get(name);
  } catch (error) {
    if (error.code === 'container.missing') return null;
    throw error;
  }
}

function formatContainer(record) {
  const { state, image, output } = record;
  const lines = [
    `Container:  ${record.id}`,
    `Image:      ${image.name ?? 'unnamed'} ${image.digest ?? `(${image.kind}, no digest)`}`,
    `Status:     ${state.status}`,
    `Exit code:  ${state.exitCode ?? 'none'}`,
    `Created:    ${record.created}`,
    `Started:    ${state.startedAt ?? 'never'}`,
    `Finished:   ${state.finishedAt ?? 'not yet'}`,
  ];
  if (state.error) lines.push(`Error:      ${state.error.code ?? state.error.name}: ${state.error.message}`);
  if (output) lines.push(`Output:     ${JSON.stringify(output.data)}${output.encoding === 'hex' ? ' (hex)' : ''}`);
  return `${lines.join('\n')}\n`;
}

async function commandRm(positional) {
  if (positional.length === 0) return usage('rm takes one or more containers');
  const containers = cliContainers();
  for (const name of positional) {
    await containers.remove(name);
    process.stdout.write(`${name}\n`);
  }
  return 0;
}

async function commandInspect(positional, options) {
  if (positional.length !== 1) return usage('inspect takes one artifact');
  if (Object.hasOwn(options, 'format') && (typeof options.format !== 'string' || options.format === '')) return usage('--format takes a path, such as sections[0].digest.sha256');
  let path = resolve(positional[0]);
  let info = await stat(path).catch(() => null);
  // A path wins; what is not a path may name a container (#348), then a stored image (#347).
  const container = info ? null : await findContainer(positional[0]);
  if (!info && !container) {
    const stored = await imageOrPath(positional[0]);
    if (stored !== positional[0]) [path, info] = [stored, await stat(stored)];
  }
  if (!info && !container) throw new PrismCodeError('load.path', `${path} does not exist`);
  // A closure has no section table; it keeps the 0.2.0 summary.
  const closure = info?.isDirectory() ?? false;
  const value = container ? await container.inspect() : closure ? closureSummary(await open(positional[0], options)) : await inspect(new Uint8Array(await readFile(path)));
  if (typeof options.format === 'string') {
    let picked;
    try {
      picked = select(value, options.format);
    } catch (error) {
      if (error instanceof PrismCodeError) return usage(error.message);
      throw error;
    }
    if (!picked.found) {
      process.stderr.write(`inspect.selector: no value at ${options.format}\n`);
      return 2;
    }
    process.stdout.write(`${typeof picked.value === 'string' ? picked.value : canonicalJson(picked.value ?? null)}\n`);
    return 0;
  }
  if (options.json) process.stdout.write(`${canonicalJson(value)}\n`);
  else if (container) process.stdout.write(formatContainer(value));
  else if (closure) process.stdout.write(`${JSON.stringify(value, null, 2)}\n`);
  else process.stdout.write(formatInspection(value));
  return 0;
}

// The sigstore packages are optional and large; load them only when one of these verbs runs.
async function commandAttestation(verb, positional, options) {
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  const cli = await import('../src/attest-cli.mjs');
  return verb === 'attest' ? cli.runAttest(positional, options, usage) : cli.runVerifyAttestation(positional, options, usage);
}

async function commandGenerate(positional, options) {
  if (positional.length !== 1) return usage('generate takes one artifact');
  if (typeof options.out !== 'string' || options.out === '') return usage('generate needs --out <dir>; it never writes to a default place');
  const language = options.lang ?? 'js';
  if (typeof language !== 'string' || !Object.hasOwn(WRITERS, language)) {
    return usage(`--lang takes ${Object.keys(WRITERS).join(', ')}`);
  }
  const holo = new Uint8Array(await readFile(resolve(positional[0])));
  const { status, out, files, record } = await generate({ holo, out: options.out, language });
  const what = `${language}, ${record.world.contract}, model blake3:${record.model.blake3.slice(0, 12)}`;
  process.stdout.write(status === 'unchanged' ? `${out} is up to date (${what})\n` : `wrote ${files.length} of ${Object.keys(record.files).length} files to ${out} (${what})\n`);
  return 0;
}

async function commandPublishModel(positional, options) {
  if (positional.length !== 1) return usage('publish-model takes one holo');
  if (typeof options.project !== 'string' || options.project === '') return usage('publish-model needs --project <dir>, the LexLean model the holo was built from');
  if (typeof options.out !== 'string' || options.out === '') return usage('publish-model needs --out <dir>; it never writes to a default place');
  const { writeHoloAppModel } = await import('../src/journey/holo-app-site.mjs');
  const out = resolve(options.out);
  const made = writeHoloAppModel({ holo: new Uint8Array(await readFile(resolve(positional[0]))), model: resolve(options.project), out });
  if (options.json) process.stdout.write(`${JSON.stringify(made)}\n`);
  else process.stdout.write(`wrote the model, ${made.files} files, to ${join(out, 'model')} and its record to ${join(out, 'app.holo.json')} (holo ${made.holo.slice(0, 19)}, model ${made.semanticId.slice(0, 12)})\n`);
  return 0;
}

async function commandExport(positional, options) {
  if (positional.length !== 1) return usage('export takes one release reference, NAME@sha256:DIGEST');
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  if (options.out !== undefined && options.tar !== undefined) return usage('give --out or --tar, not both');
  const { exportBrowser } = await import('../src/export.mjs');
  const { receipt, path, attestations } = exportBrowser({
    project: options.project ?? '.',
    reference: positional[0],
    out: options.tar === undefined ? (options.out ?? 'export') : undefined,
    tar: options.tar,
  });
  if (options.json) {
    process.stdout.write(`${canonicalJson(receipt)}\n`);
    return 0;
  }
  process.stdout.write(`exported ${receipt.files.length} files of ${receipt.release_digest} to ${path} (integrity only)\n`);
  process.stdout.write(`tree ${receipt.tree_digest}\n`);
  process.stdout.write(attestations ? `${attestations.bundles} attestation bundle(s) in ${attestations.path}\n` : 'the holo carries no attestations\n');
  return 0;
}

// A registry client and a store are not needed by any other verb; load them only when one of these runs.
async function commandTransfer(verb, positional, options) {
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  // A push to GitHub publishes for browsers (push-github.mjs, a client concern); every other push goes to a registry or store.
  if (verb === 'push' && positional.at(-1) === 'ipfs') return (await import('../src/push-ipfs.mjs')).runPushIpfs(positional, options, usage);
  if (verb === 'push' && /^github:/.test(positional.at(-1) ?? '')) return (await import('../src/push-github.mjs')).runPushGithub(positional, options, usage);
  const cli = await import('../src/push-pull-cli.mjs');
  return verb === 'push' ? cli.runPush(positional, options, usage) : cli.runPull(positional, options, usage);
}

const CHECK_OPTIONS = ['policy', 'replay', 'json', 'key', 'certificate-identity', 'certificate-identity-regexp', 'certificate-oidc-issuer', 'trusted-root'];

/** True when `check` was given a holo, a path ending in `.holo` or a file; otherwise it is the deprecated `build --check`. */
function namesHolo(positional) {
  const [first] = positional;
  if (first === undefined) return false;
  if (/\.holo$/i.test(first)) return true;
  try {
    return statSync(resolve(first)).isFile();
  } catch {
    return false;
  }
}

/**
 * The signer policy of `check` (#270): a PEM public key, or a certificate identity and issuer, and optionally
 * a pinned trusted root. Undefined when none is named, and then no signature counts.
 */
async function signerOf(options) {
  const named = ['key', 'certificate-identity', 'certificate-identity-regexp', 'certificate-oidc-issuer', 'trusted-root'].filter((name) => Object.hasOwn(options, name));
  if (named.length === 0) return undefined;
  for (const name of named) if (typeof options[name] !== 'string' || options[name] === '') throw new VerificationError(`--${name} takes a value`, { check: 'policy.invalid' });
  let key;
  if (options.key !== undefined) {
    try {
      key = await readFile(resolve(options.key), 'utf8');
    } catch (cause) {
      throw new VerificationError(`the key ${options.key} cannot be read: ${cause.code ?? cause.message}`, { check: 'policy.unreadable', cause });
    }
  }
  return {
    key,
    certificateIdentity: options['certificate-identity'],
    certificateIdentityRegexp: options['certificate-identity-regexp'],
    certificateOidcIssuer: options['certificate-oidc-issuer'],
    trustedRoot: options['trusted-root'] === undefined ? undefined : resolve(options['trusted-root']),
  };
}

async function commandCheck(positional, options) {
  const unknown = Object.keys(options).find((name) => !CHECK_OPTIONS.includes(name));
  if (unknown) return usage(`check has no option --${unknown}`);
  if (Object.hasOwn(options, 'policy') && (typeof options.policy !== 'string' || options.policy === '')) return usage('--policy takes a file');
  if (Object.hasOwn(options, 'replay') && (typeof options.replay !== 'string' || options.replay === '')) return usage('--replay takes a file');
  if (positional.length !== 1) return usage('check takes one holo');
  let verdict;
  try {
    verdict = await check(positional[0], { policy: options.policy, replay: options.replay, signer: await signerOf(options) });
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    process.stderr.write(`no verdict: ${error.check ?? error.code}: ${error.message}\n`);
    return CHECK_EXIT.NO_VERDICT;
  }
  process.stdout.write(options.json ? verdictJson(verdict) : formatVerdict(verdict, positional[0]));
  return exitCodeOf(verdict);
}

/**
 * `run` gates on `check` (issue #282): the holo is judged against the policy,
 * with the capability set it will run under, before it is opened. A verdict
 * that fails refuses to start (exit 1) and prints the verdict, as `check`
 * does; no verdict refuses with exit 2. `--allow-unverified` starts it anyway,
 * with a warning on every start; it is never the default. A closure has no
 * section table, so it cannot be judged: it runs only with the flag.
 */
async function gateRun(path, options) {
  const allow = options['allow-unverified'] === true;
  const isHolo = (await stat(resolve(path)).catch(() => null))?.isFile() ?? false;
  if (!isHolo) {
    if (allow) return { verdict: null, warning: `${path} is a closure, which check cannot judge; running it unverified (--allow-unverified)` };
    process.stderr.write(`run.unverified: ${path} is a closure, which check cannot judge; build a .holo, or pass --allow-unverified to run it anyway\n`);
    return { refuse: CHECK_EXIT.NO_VERDICT };
  }
  let capabilities = null;
  if (options.capabilities) {
    const { parseCapabilities, grantOf } = await import('../src/capabilities.mjs');
    capabilities = grantOf(parseCapabilities(new Uint8Array(await readFile(resolve(options.capabilities)))), options['capability-set'] ?? 'default').members;
  }
  let verdict;
  try {
    verdict = await check(path, { policy: options.policy, capabilities });
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    if (allow) return { verdict: null, warning: `${unverifiedWarning(null, error)} (--allow-unverified)` };
    process.stderr.write(`no verdict: ${error.check ?? error.code}: ${error.message}\nrun refused: pass --allow-unverified to run a holo check cannot judge\n`);
    return { refuse: CHECK_EXIT.NO_VERDICT };
  }
  if (verdict.passed) return { verdict, warning: null };
  if (allow) return { verdict, warning: `${unverifiedWarning(verdict)} (--allow-unverified)` };
  refusal(path, verdict);
  return { refuse: exitCodeFor(errorFromVerdict(verdict, ASSURANCE.RANK)) };
}

function refusal(path, verdict) {
  process.stderr.write(formatVerdict(verdict, path));
  process.stderr.write('run refused: the holo did not pass check. Raise its evidence, run it under a policy that accepts it (--policy), or pass --allow-unverified.\n');
}

/**
 * One run as a container (#348). stdout holds the guest's output and nothing
 * else, as the container tool's `run` does; everything about the run goes to stderr. The exit
 * code is the container's. The record stays until `rm`, unless `--rm`.
 */
async function commandRunOnce(path, input, options) {
  const container = await cliContainers().create(resolve(path), input, {
    model: options.model ? resolve(options.model) : null,
    capabilities: options.capabilities ? resolve(options.capabilities) : null,
    capabilitySet: options['capability-set'],
    policy: options.policy === undefined ? undefined : typeof options.policy === 'object' ? options.policy : () => readPolicy(options.policy),
    allowUnverified: options['allow-unverified'] === true,
    rm: options.rm === true,
  });
  await container.start();
  if (container.output) process.stdout.write(container.output);
  // On a terminal an answer with no line end would run into the line after it; a pipe gets the bytes as they are.
  if (container.output && process.stdout.isTTY && process.stderr.isTTY && !/\n$/.test(String(container.output))) process.stderr.write('\n');
  const { error } = container;
  if (error?.verdict) refusal(path, error.verdict);
  else if (error instanceof VerificationError) process.stderr.write(`no verdict: ${error.check ?? error.code}: ${error.message}\nrun refused: pass --allow-unverified to run a holo check cannot judge\n`);
  else if (error) process.stderr.write(`${error.code ?? error.name}: ${error.message}\n`);
  if (options.rm !== true) process.stderr.write(`container ${container.id} exited ${container.exitCode}\n`);
  return container.exitCode;
}

/** A path, or the stored image a name, tag or id names (#347): `run calc:1` runs the image `pull` or `build` kept. */
async function imageOrPath(argument) {
  const { imageArgument } = await import('../src/push-pull-cli.mjs');
  return imageArgument(argument, (path) => stat(path).then(() => true, () => false));
}

/**
 * True when `path` is a Prism project: a folder that holds `prism.toml`, or a LexLean model as `check` finds one (the
 * folder itself, or its one child that is a project). A closure directory is neither, and runs as it did.
 */
function isProject(path, explicit = null) {
  const root = resolve(path);
  if (existsSync(join(root, 'prism.toml'))) return true;
  try {
    lexleanProjectDir(root, null, explicit);
    return true;
  } catch {
    return false;
  }
}

/**
 * `run` of a project: build it, then run exactly what was built. `build` checks the model, has Lean's kernel prove
 * every theorem and replays every acceptance vector, all in this process, so the evidence is established here and
 * needs no signature to carry it. The policy the run is judged by pins the one holo this build wrote, by its
 * digest: nothing else passes it, and a holo from anywhere else is still judged by the default policy.
 * Resolves `{ path, policy }`, or `{ code }` when the build did not pass.
 */
async function buildToRun(dir, options) {
  const model = await import('../src/model-cli.mjs');
  const pinned = async (path) => ({ path: resolve(path), policy: await pinnedPolicy(resolve(path), 'built-here') });
  // The model is as it was when it was last built: that build proved it and replayed it, and would write the same bytes.
  const kept = await model.modelBuilt(dir, { project: options.project ?? null });
  if (kept?.kind === 'holo') {
    process.stderr.write(`running ${basename(kept.path)}, the build of the model as it is on disk\n`);
    return pinned(kept.path);
  }
  // The model changed: say what runs while it is checked, proved and built, rather than leave the terminal silent.
  process.stderr.write('building: the project changed since its last build\n');
  const built = await model.modelBuild(dir, { project: options.project ?? null, log: (line) => process.stderr.write(`  ${line}\n`) });
  if (built.code !== 0) {
    process.stderr.write(model.formatReport(built.report));
    process.stderr.write('run refused: the project did not build. Fix what the report names, then run again.\n');
    return { code: built.code };
  }
  const { artifact, theoremsVerified, vectorsPassed, reused } = built.report.summary;
  if (!/\.holo$/i.test(artifact)) {
    process.stderr.write(`run refused: the project builds ${artifact}, which is not a holo; replay it with prism-code verify\n`);
    return { code: CHECK_EXIT.NO_VERDICT };
  }
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  process.stderr.write(reused
    ? `built ${artifact}: ${plural(theoremsVerified, 'theorem')} proved by the earlier build that judged this model\n`
    : `built ${artifact}: ${plural(theoremsVerified, 'theorem')} proved, ${plural(vectorsPassed, 'acceptance vector')} replayed, in this process\n`);
  return pinned(artifact);
}

/**
 * A holo from anywhere that the default policy refuses, re-checked by the one who runs it: its seal holds, it answers
 * every acceptance vector it carries, and Lean's kernel, in this process, just proved again every theorem of the
 * proof record it carries. Then it runs under a policy that pins this one archive by digest. Resolves that policy,
 * or null when the default policy already accepts the holo, or when any of the three does not hold: a holo that
 * carries no proof record is not proved here, and is judged by the default policy as before.
 */
async function reprovedToRun(path) {
  const isHolo = (await stat(resolve(path)).catch(() => null))?.isFile() ?? false;
  if (!isHolo) return null;
  let verdict;
  try {
    verdict = await check(path, {});
  } catch (error) {
    if (!(error instanceof PrismError)) throw error;
    return null;
  }
  if (verdict.passed) return null;
  const model = await import('../src/model-cli.mjs');
  const verified = await model.modelVerify(path, {});
  const { sealed, vectors, reproved } = verified.report.summary;
  if (verified.code !== 0 || sealed?.passed !== true || vectors?.passed !== true || reproved?.passed !== true) return null;
  process.stderr.write(`proved again here: ${reproved.theorems?.length ?? 'every'} theorem${reproved.theorems?.length === 1 ? '' : 's'} by Lean's kernel, ${vectors.replayed} acceptance vector${vectors.replayed === 1 ? '' : 's'} replayed, in this process\n`);
  return pinnedPolicy(resolve(path), 'reproved-here');
}

// The holospace link flag that opens the page with the IDE shown, as the shell reads it.
const IDE_SHOWN = 'edit';

async function commandRun(positional, options) {
  if (positional.length > 2) return usage('run takes one artifact and at most one input');
  // `--watch` keeps a project running as it changes: every save is built again (only what changed, build-cache.mjs),
  // and every open page, the app's own and its holospace, opens the new holo.
  // A project served, not asked one request, is being worked on: it is watched unless told not to (--no-watch), and
  // its holospace opens with the IDE shown and its saves written to the project on disk (&dev), in one window.
  const serving = !Object.hasOwn(options, 'input') && positional.length < 2;
  const projectHere = positional.length === 0 ? isProject('.', options.project ?? null) : isProject(positional[0], options.project ?? null);
  const watching = options.watch === true || (serving && projectHere && options['no-watch'] !== true);
  delete options['no-watch'];
  // On a terminal, run opens the app in the browser itself, unless told not to; a script or CI gets the address only.
  const opening = options['no-open'] !== true && process.stdout.isTTY === true && !process.env.CI;
  delete options['no-open'];
  const watched = { path: positional[0] ?? '.', project: options.project ?? null };
  delete options.watch;
  // No artifact, or a project folder: build the project and run what it built.
  if (watching && positional.length > 0 && !isProject(positional[0], options.project ?? null)) return usage('--watch builds a project as it changes; name a project folder, or run it in one, not a holo');
  if (positional.length === 0 || isProject(positional[0], options.project ?? null)) {
    if (positional.length === 0 && !isProject('.', options.project ?? null)) return usage('run takes a holo, or runs the project in this folder: there is no project here');
    if (options.policy !== undefined || options['allow-unverified'] !== undefined) return usage('--policy and --allow-unverified judge a holo; a project is built and proved here before it runs');
    const built = await buildToRun(positional[0] ?? '.', options);
    if (built.code !== undefined) return built.code;
    positional[0] = built.path;
    options.policy = built.policy;
    delete options.project;
  } else {
    // A holo link: the holo from the stores the link names and those this machine knows, taken only if it is the label.
    if (positional[0].startsWith('holo://')) {
      const { holoFile } = await import('../src/journey/stores.mjs');
      try {
        const { file, store } = await holoFile(positional[0]);
        process.stderr.write(`${positional[0].slice(7, 26)}... from ${store}: the bytes of its label\n`);
        positional[0] = file;
      } catch (error) {
        if (!String(error.code ?? '').startsWith('holo.')) throw error;
        process.stderr.write(`${error.code}: ${error.message}\n`);
        return error.code === 'holo.link' ? 1 : 2;
      }
    }
    // An app's name, <owner>/<repository>, where no file, folder or local image here has it: the app the Prism
    // registry resolves the name to, taken only if its bytes are the label the registry names.
    else if (!existsSync(resolve(positional[0])) && (await import('../src/journey/stores.mjs')).isAppName(positional[0]) && (await imageOrPath(positional[0])) === positional[0]) {
      const { namedHoloFile } = await import('../src/journey/stores.mjs');
      try {
        const { file, label } = await namedHoloFile(positional[0]);
        process.stderr.write(`${positional[0]} is ${label.slice(0, 19)}... in the Prism registry: the bytes of its label\n`);
        positional[0] = file;
      } catch (error) {
        if (!String(error.code ?? '').startsWith('holo.')) throw error;
        process.stderr.write(`${error.code}: ${error.message}\n`);
        return error.code === 'holo.link' ? 1 : 2;
      }
    }
    positional[0] = await imageOrPath(positional[0]);
    // A holo the caller names no policy for, which the default policy would refuse: prove it again here, then run it.
    if (options.policy === undefined && options['allow-unverified'] === undefined) {
      const reproved = await reprovedToRun(positional[0]);
      if (reproved) options.policy = reproved;
    }
  }
  for (const name of ['capabilities', 'capability-set', 'policy', 'record']) {
    if (name === 'policy' && typeof options.policy === 'object') continue;
    if (Object.hasOwn(options, name) && (typeof options[name] !== 'string' || options[name] === '')) return usage(`--${name} takes a value`);
  }
  if (Object.hasOwn(options, 'input') && typeof options.input !== 'string') return usage('--input takes a value');
  if (Object.hasOwn(options, 'input') && positional.length === 2) return usage('give the input once: as the second argument or as --input');
  const input = options.input ?? positional[1];
  if (input !== undefined) {
    if (options.port !== undefined || options.host !== undefined) return usage('--port and --host serve the holo; they do not go with an input');
    return commandRunOnce(positional[0], input, options);
  }
  if (options.rm !== undefined) return usage('--rm needs an input: a served holo is not a container yet');
  const gate = await gateRun(positional[0], options);
  if (gate.refuse !== undefined) return gate.refuse;
  if (gate.warning) process.stderr.write(`warning: ${gate.warning}\n`);
  const opened = await open(positional[0], options);
  const app = options.record ? recordingApplication(opened, options.record) : opened;
  const port = options.port === undefined ? 0 : Number(options.port);
  if (!Number.isInteger(port) || port < 0 || port > 65535) return usage('--port must be 0..65535');
  // The app opens in its own holospace, framed, with its IDE, from this server alone: the holospace page is served
  // beside the holo, so the browser reads both from one origin and asks nothing about reaching this machine. Its files
  // come from IPFS, each admitted by its pinned label, and are kept under PRISM_HOME, so a run with no network opens from what was kept.
  // The page takes the holo only if it is the label the link names. The app's page alone stays at the server's root.
  const holo = new Uint8Array(await readFile(positional[0]));
  const { kappa } = await import('../src/blake3.mjs');
  // The page is the release this prism-code pins, kept from IPFS and served only as the bytes the pin names.
  const { holospaceRelease } = await import('../src/holospace-link.mjs');
  const { prismHome } = await import('../src/home.mjs');
  const shell = { pin: await holospaceRelease(), dir: join(prismHome(), 'cache', 'holospace-shell') };
  // A holo built in a project made from the canonical template has that project served beside it, so its IDE shows the
  // template's own tree (template-workspace.mjs). The holo itself carries only what decides its model.
  const { workspaceOfHolo } = await import('../src/template-workspace.mjs');
  const project = workspaceOfHolo(positional[0]);
  const { url, holospaceUrl, close, swap, runtime } = await serve(app, { port, host: options.host ?? '127.0.0.1', holo, shell, workspace: project ?? null, live: watching });
  const opens = holospaceUrl ? `${holospaceUrl}#app=${kappa(holo)}&holo=${encodeURIComponent('/_hologram/app.holo')}${watching && project ? `&dev&${IDE_SHOWN}` : ''}` : url;
  if (holospaceUrl) process.stdout.write(`open: ${opens}\n`);
  process.stdout.write(`${app.name ?? 'application'} (${app.kind}) at ${url}\n`);
  process.stdout.write(app.capabilities.set === null ? 'capabilities: none granted\n' : `capabilities: set ${app.capabilities.set} of ${options.capabilities}\n`);
  if (app.world?.contract) process.stdout.write(`world: ${app.world.contract} within the grant, ${app.world.pure ? 'pure' : `impure (${app.world.effects.join(', ')})`}\n`);
  if (options.record) process.stdout.write(`recording: every dispatch to ${options.record}\n`);
  process.stdout.write(gate.verdict?.passed ? `check: passed, ${gate.verdict.level}, policy ${gate.verdict.policy.name}\n` : 'check: NOT PASSED, running unverified\n');
  if (holospaceUrl && project) process.stdout.write(`workspace: ${project.root}, shown in the IDE as the template keeps it\n`);
  // Which holospace it opens in, so what ran is never in doubt: the release this server gives the page, and the
  // kernel and IDE that release names, each by its label.
  const ran = await runtime();
  const short = (label) => (label ? `${label.slice(0, 19)}…` : 'not named');
  if (ran) process.stdout.write(ran.release ? `holospace: release ${ran.release}, kernel ${short(ran.kernel)}, IDE ${short(ran.ide)}\n` : 'holospace: the pinned release is not kept yet; each file of it is fetched from IPFS as the page asks for it\n');
  const stopWatching = watching ? await watchProject(watched, options, swap) : () => {};
  // The browser opens once everything is said, on the server that is now listening.
  if (opening) (await import('../src/dev-cli.mjs')).openBrowser(opens);
  await new Promise((done) => {
    for (const signal of ['SIGINT', 'SIGTERM']) process.once(signal, () => { stopWatching(); close().then(done); });
  });
  return 0;
}

// What a save writes that is not an edit: build output, tools' state, and the files a build writes itself.
const NOT_AN_EDIT = /(^|[\\/])(\.prism|\.lexlean|\.lake|node_modules|\.git|\.claude|\.agents|\.qortara)([\\/]|$)|(^|[\\/])(session\.json|CONFORMANCE\.md)$/;

/**
 * `run --watch`: build the project again after each save and serve what it built. A build reuses what did not change
 * (build-cache.mjs), so a page edit is written in about a second and nothing unchanged is proved again; the new holo
 * runs under a policy that pins it by digest, as the first did, and `swap` tells every open page its label. A save
 * that does not build leaves the last build serving and prints why. Resolves a function that stops watching.
 */
async function watchProject(watched, options, swap) {
  const { watch } = await import('node:fs');
  const model = await import('../src/model-cli.mjs');
  const root = resolve(watched.path);
  let timer = null;
  let building = false;
  let again = false;
  const rebuild = async () => {
    if (building) {
      again = true;
      return;
    }
    building = true;
    const started = Date.now();
    try {
      const built = await model.modelBuild(watched.path, { project: watched.project });
      if (built.code !== 0) {
        process.stderr.write(model.formatReport(built.report));
        process.stderr.write('watch: this change does not build; the last build is still served\n');
      } else {
        const path = resolve(built.report.summary.artifact);
        const next = await open(path, { ...options, policy: await pinnedPolicy(path, 'built-here') });
        const { label, changed, page } = swap(next, new Uint8Array(await readFile(path)));
        const reused = built.report.summary.reused;
        const pages = !changed ? 'the holo is unchanged: no page reloads' : page ? 'the page changed: open pages reload' : 'only the model changed: open pages keep their state and take it';
        process.stdout.write(`watch: ${label} served in ${Date.now() - started} ms${reused?.build ? ', every input as before' : reused?.model ? ', the model as before: only the page was built again' : ', proved again'}; ${pages}\n`);
      }
    } catch (error) {
      process.stderr.write(`watch: ${error?.message ?? error}\n`);
    } finally {
      building = false;
      if (again) {
        again = false;
        rebuild();
      }
    }
  };
  const watcher = watch(root, { recursive: true }, (event, file) => {
    if (!file || NOT_AN_EDIT.test(String(file))) return;
    clearTimeout(timer);
    timer = setTimeout(rebuild, 60);
  });
  process.stdout.write(`watch: building ${root} again on every save\n`);
  return () => watcher.close();
}

async function commandManifest(positional, options) {
  if (positional.length > 1) return usage('manifest takes at most one project directory');
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  if (options.target !== undefined && !['browser', 'node'].includes(options.target)) return usage('--target is browser or node');
  // --json prints one prism/report/1 report, as check, build, verify and vectors do, and keeps the members it always
  // had (files, target, manifest, warnings) beside the report's. A refused manifest is a report too, then the error.
  const started = Date.now();
  const report = (ok, summary, diagnostics, rest = {}) => process.stdout.write(`${canonicalJson({ schema: 'prism/report/1', ok, command: 'manifest', durationMs: Date.now() - started, summary, diagnostics, ...rest })}\n`);
  const row = (code, severity, message, file) => ({ code, severity, file, line: null, column: null, message, remediation: null });
  let result;
  try {
    result = await readManifest(resolve(positional[0] ?? '.'), { target: options.target ?? null });
  } catch (error) {
    if (options.json && error instanceof PrismCodeError) report(false, {}, [row(error.code, 'error', error.message, 'prism.toml')]);
    throw error;
  }
  const { manifest, warnings, files, grant } = result;
  if (options.json) {
    const summary = { application: manifest.application.name, version: manifest.application.version, files: files.length, warnings: warnings.length };
    report(true, summary, warnings.map((w) => row(w.rule, 'warning', w.message, files[0] ?? 'prism.toml')), { files, target: result.target, manifest, warnings });
    return 0;
  }
  const app = manifest.application;
  const granted = grant.capabilities === null ? 'none granted' : `set ${grant.capabilitySet}${manifest.capabilities?.file ? ` of ${manifest.capabilities.file}` : ' (inline)'}`;
  const variables = Object.entries(manifest.variables ?? {}).map(([name, entry]) => (typeof entry === 'object' && entry.secret ? `${name} (secret)` : name));
  process.stdout.write(`${app.name} ${app.version} from ${files.join(' + ')}\n`);
  process.stdout.write(`capabilities: ${granted}\n`);
  process.stdout.write(`variables: ${variables.length ? variables.join(', ') : 'none'}\n`);
  const declared = manifestProviders(manifest);
  if (declared.length > 0) process.stdout.write(`providers: ${declared.map((p) => `${p.name} (${p.type})`).join(', ')}\n`);
  for (const w of warnings) process.stderr.write(`warning: ${w.rule}: ${w.message}\n`);
  return 0;
}

async function commandProviders(positional, options) {
  const [verb, directory, ...extra] = positional;
  if ((verb !== 'up' && verb !== 'down') || extra.length > 0) return usage('providers takes up or down, and at most one project directory');
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  if (options.target !== undefined && !['browser', 'node'].includes(options.target)) return usage('--target is browser or node');
  const project = await readManifest(resolve(directory ?? '.'), { target: options.target ?? null });
  for (const w of project.warnings) process.stderr.write(`warning: ${w.rule}: ${w.message}\n`);
  const onMessage = ({ capability, type, message }) => {
    if (type === 'info') process.stderr.write(`${capability}: ${message}\n`);
  };
  if (verb === 'down') {
    const { providers } = await releaseProviders(project, { onMessage });
    if (options.json) process.stdout.write(`${canonicalJson({ providers })}\n`);
    else process.stdout.write(`released: ${providers.length ? providers.join(', ') : 'none'}\n`);
    return 0;
  }
  const { env, providers, withheld } = await resolveProviders(project, { onMessage });
  for (const w of withheld) process.stderr.write(`warning: capability ${w.capability} returned ${w.name}, and the capability set does not allow the variable ${w.variable}; it is withheld\n`);
  if (options.json) {
    process.stdout.write(`${canonicalJson({ env, providers, withheld })}\n`);
    return 0;
  }
  if (providers.length === 0) process.stdout.write('providers: none declared\n');
  for (const p of providers) process.stdout.write(`${p.name} (${p.type}): ${p.variables.length ? p.variables.join(', ') : 'no variables'}\n`);
  return 0;
}

const MODEL_OPTIONS = { lock: ['project', 'check', 'toolchain', 'json'], check: ['project', 'json'], build: ['project', 'out', 'json', 'check', 'no-sources'], verify: ['project', 'policy', 'json'] };

/**
 * The model verbs (src/model-cli.mjs): check, build and verify, each in this process. LexLean as WebAssembly checks the
 * model, Lean's kernel as WebAssembly proves every theorem, and the app is written with nothing compiled.
 */
async function commandModel(verb, positional, options) {
  for (const removed of ['local', 'hosted', 'remote', 'lean', 'unstable-author']) {
    if (Object.hasOwn(options, removed)) return usage(`${verb} no longer takes --${removed}: it runs in this process, LexLean and Lean's kernel as WebAssembly`);
  }
  const unknown = Object.keys(options).find((name) => !MODEL_OPTIONS[verb].includes(name));
  if (unknown) return usage(`${verb} has no option --${unknown}`);
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  if (positional.length > 1) return usage(`${verb} takes at most one ${verb === 'verify' ? 'holo or project directory' : 'project directory'}`);
  const model = await import('../src/model-cli.mjs');
  const shared = { project: options.project ?? null, log: options.json ? () => {} : (line) => process.stderr.write(`${line}\n`) };
  let result;
  if (verb === 'lock') result = await model.modelLock(positional[0], { project: shared.project, check: options.check === true, toolchain: options.toolchain === true });
  else if (verb === 'check' || (verb === 'build' && options.check)) result = await model.modelCheck(positional[0], shared);
  else if (verb === 'build') result = await model.modelBuild(positional[0], { ...shared, out: options.out ?? null, sources: options['no-sources'] !== true });
  else result = await model.modelVerify(positional[0], { ...shared, policy: options.policy ?? null });
  process.stdout.write(options.json ? `${JSON.stringify(result.report, null, 2)}\n` : model.formatReport(result.report));
  return result.code;
}

/** `eval`: what the model on disk answers, before anything is built (src/model-cli.mjs, modelEval). */
async function commandEval(positional, options) {
  const unknown = Object.keys(options).find((name) => !['project', 'vectors', 'as-vector', 'json'].includes(name));
  if (unknown) return usage(`eval has no option --${unknown}`);
  const bad = missingValue(options);
  if (bad) return usage(`--${bad} takes a value`);
  if (positional.length === 0 && options.vectors !== true) return usage('eval takes one or more requests, or --vectors');
  if (options['as-vector'] === true && positional.length === 0) return usage('--as-vector writes the vector of each request given; name the requests');
  const model = await import('../src/model-cli.mjs');
  const result = await model.modelEval(null, { project: options.project ?? null, requests: positional, vectors: options.vectors === true, asVector: options['as-vector'] === true });
  process.stdout.write(options.json ? `${JSON.stringify(result.report, null, 2)}\n` : model.formatReport(result.report));
  return result.code;
}

/** `brief` and `defects` (brief-cli.mjs): the brief as a page, and the defects the model must catch. */
async function commandBrief(verb, positional, options) {
  const allowed = verb === 'brief' ? ['print', 'json'] : ['json'];
  const unknown = Object.keys(options).find((name) => !allowed.includes(name));
  if (unknown) return usage(`${verb} has no option --${unknown}`);
  if (positional.length > 1) return usage(`${verb} takes at most one workspace folder`);
  const cli = await import('../src/brief-cli.mjs');
  const result = verb === 'brief'
    ? await cli.modelBrief(positional[0] ?? '.', { print: options.print === true })
    : await cli.modelDefects(positional[0] ?? '.', { log: options.json ? () => {} : (line) => process.stderr.write(`  ${line}\n`) });
  if (options.json) process.stdout.write(`${JSON.stringify(result.report, null, 2)}\n`);
  else {
    const s = result.report.summary;
    const lines = [`${result.report.ok ? 'ok      ' : 'failed  '} ${verb}, in ${result.report.durationMs} ms`];
    if (verb === 'brief') {
      if (options.print) process.stdout.write(s.text);
      lines.push(`  brief      ${options.print ? 'printed above' : `written to ${s.brief}`}${s.hasBrief ? '' : '; there is no model/brief.toml yet, so it shows the registers alone'}`);
      lines.push(`  rows       ${s.guarantees} guarantees and ${s.refusals} refusals; ${s.proved === null ? 'not checked yet: run prism-code build' : `${s.proved} of ${s.guarantees + s.refusals} proved by the last build's kernel`}`);
      if (s.hasBrief) lines.push(`  brief      ${s.limits} limits, ${s.defects} defects${s.defectsCaught === null ? ' (not run: prism-code defects)' : `, ${s.defectsCaught} caught when last run`}`);
    } else {
      for (const r of s.results) lines.push(`  ${r.caught ? 'caught ' : 'MISSED '}  ${r.guarantee}: ${r.defect}${r.caught ? ` (by ${r.by.join(', ')})` : ''}`);
      lines.push(`  defects    ${s.caught} of ${s.defects} caught`);
    }
    for (const d of result.report.diagnostics) lines.push(`  error   ${d.file}: ${d.code}: ${d.message}`, ...(d.remediation ? [`          ${d.remediation}`] : []));
    process.stdout.write(`${lines.join('\n')}\n`);
  }
  return result.code;
}

/** `skill --out <dir>`: copy the skill this package ships into a project folder. Reads only the package. */
async function commandSkillCopy(options) {
  if (typeof options.out !== 'string' || options.out === '') return usage('skill needs --out <dir>; it never writes to a default place');
  const { copySkill } = await import('../src/skills.mjs');
  const { directory, files } = copySkill(resolve(options.out));
  process.stdout.write(`wrote ${files.length} files to ${directory}\n${files.map((f) => `  ${f}\n`).join('')}`);
  return 0;
}

/** One verb's usage lines and its options block, from the usage text, or null when the usage text has none. */
function commandHelp(command) {
  const lines = USAGE.split('\n');
  const options = new RegExp(`^Options for ${command}( [^:]*)?:`);
  const out = [];
  for (let i = 0; i < lines.length; i++) {
    if (!(lines[i] === `  prism-code ${command}` || lines[i].startsWith(`  prism-code ${command} `) || options.test(lines[i]))) continue;
    out.push(lines[i]);
    while (i + 1 < lines.length && /^ {20,}\S/.test(lines[i + 1])) out.push(lines[++i]);
  }
  return out.length ? `${out.join('\n')}\n` : null;
}

// Set once a verb or a plugin runs; error hooks run only after one did.
let ran = null;

async function commandPlugin(command, args) {
  const file = BUILTINS.has(command) ? null : discover().get(command);
  if (!file) return usage(`unknown command ${command}`);
  const { problem } = readMetadata(file);
  if (problem) return usage(`prism-${command} is not a valid plugin: ${problem}`);
  ran = command;
  return runPlugin(file, args);
}

async function main(argv) {
  // A deprecated verb or flag becomes its new term here, with one warning each (#347).
  const [word, ...rest] = resolveAliases(argv, (warning) => process.stderr.write(`${warning}\n`), (verb) => BUILTINS.has(verb));
  // The container tool's singular management commands name the plural groups: `image ls` is `images ls` (#347).
  const command = moduleOf(word);
  if (!command || command === '--help' || command === '-h' || command === 'help') {
    process.stdout.write(command ? USAGE + pluginHelp(listPlugins({ builtins: BUILTINS })) : USAGE);
    return command ? 0 : 64;
  }
  if (command === '--version' || command === '-v' || command === 'version') {
    // With --json, also the BLAKE3 κ-label of the package that is running (self-label.mjs), to check against the one
    // published for this version away from npm.
    if (rest.includes('--json')) {
      const { packageLabel } = await import('../src/self-label.mjs');
      const { blake3, files } = packageLabel();
      process.stdout.write(`${JSON.stringify({ schema: 'prism-code/version/1', version, blake3, files })}\n`);
      return 0;
    }
    process.stdout.write(`${version}\n`);
    return 0;
  }
  // `prism-code <module> <verb>` (#441): a module's verb, or the flat verb it names.
  const group = groupVerb(command, rest);
  if (group !== null) return group.verb.run ? group.verb.run(rest.slice(1)) : main([group.verb.flat, ...rest.slice(1)]);
  // A top-level alias that is also a module (`images` for `images ls`) applies only when no group verb follows.
  const helps = rest.includes('--help') || rest.includes('-h');
  if (Object.hasOwn(TOP_LEVEL, command) && !(Object.hasOwn(GROUPS, command) && helps)) return main([...TOP_LEVEL[command], ...rest]);
  if (Object.hasOwn(GROUPS, command) && !helps) {
    return usage(`${command} takes one of ${Object.keys(GROUPS[command]).join(', ')}`);
  }
  // `--help` after a built-in verb prints that verb's usage and runs nothing.
  const own = rest.includes('--') ? rest.slice(0, rest.indexOf('--')) : rest;
  if (BUILTINS.has(command) && (own.includes('--help') || own.includes('-h'))) {
    const help = commandHelp(command);
    if (help !== null) {
      process.stdout.write(help);
      return 0;
    }
  }
  const { positional, options } = parse(rest);
  if (BUILTINS.has(command)) ran = command;
  switch (command) {
    case 'vectors':
      return commandVectors(positional, options);
    case 'record':
      return commandRecord(positional, options);
    case 'replay':
      return commandReplay(positional, options);
    case 'inspect':
      return commandInspect(positional, options);
    case 'run':
      return commandRun(positional, options);
    case 'generate':
      return commandGenerate(positional, options);
    case 'export':
      return commandExport(positional, options);
    case 'publish-model':
      return commandPublishModel(positional, options);
    case 'rm':
      return commandRm(positional);
    case 'manifest':
      return commandManifest(positional, options);
    case 'providers':
      return commandProviders(positional, options);
    case 'init': {
      const { runInit } = await import('../src/init-cli.mjs');
      return runInit(rest);
    }
    case 'dev': {
      const { runDev } = await import('../src/dev-cli.mjs');
      return runDev(rest);
    }
    case 'edit': {
      const { runEdit } = await import('../src/edit-cli.mjs');
      return runEdit(rest);
    }
    case 'design': {
      if (positional.length > 1) return usage('design takes [<dir>] [--json]');
      const { designCatalogue, designMarkdown } = await import('../src/design/describe.mjs');
      const dir = resolve(positional[0] ?? '.');
      const themeFile = [join(dir, 'design', 'theme.json'), join(dir, 'app', 'design', 'theme.json')].find((file) => existsSync(file));
      const themeBytes = themeFile ? new Uint8Array(await readFile(themeFile)) : null;
      try {
        process.stdout.write(options.json ? `${JSON.stringify(designCatalogue(themeBytes), null, 2)}
` : designMarkdown(themeBytes));
      } catch (error) {
        if (error?.code !== 'design.theme') throw error;
        process.stderr.write(`design.theme: ${error.message}
${error.remediation}
`);
        return 1;
      }
      return 0;
    }
    case 'skill': {
      if (rest[0] !== 'verify') return positional.length === 0 ? commandSkillCopy(options) : usage('skill takes --out <dir>, or verify [<dir>]');
      if (rest.length > 2) return usage('skill takes --out <dir>, or verify [<dir>]');
      const skills = await import('../src/skills.mjs');
      const dirs = rest[1] ? [resolve(rest[1])] : skills.installedSkillDirs();
      if (dirs.length === 0) {
        process.stderr.write('skill verify: no installed prism skill here; name a skill folder, such as the one prism-code skill --out <dir> wrote\n');
        return 2;
      }
      let failed = false;
      for (const dir of dirs) {
        const { ok, lines } = await skills.verifyInstalled(dir);
        process.stdout.write(`${lines.join('\n')}\n`);
        if (!ok) failed = true;
      }
      return failed ? 1 : 0;
    }
    case 'attest':
    case 'verify-attestation':
      return commandAttestation(command, positional, options);
    case 'push':
    case 'pull':
      return commandTransfer(command, positional, options);
    case 'check':
      // A holo is judged against a policy; anything else is the project, whose model is checked and proved.
      if (namesHolo(positional)) return commandCheck(positional, options);
      return commandModel('check', positional, options);
    case 'lock':
    case 'build':
    case 'verify':
      return commandModel(command, positional, options);
    case 'eval':
      return commandEval(positional, options);
    case 'brief':
    case 'defects':
      return commandBrief(command, positional, options);
    default:
      return commandPlugin(command, rest);
  }
}

const argv = process.argv.slice(2);
// Inside a project made by a newer prism-code, an older one (a stale install answering a bare `npx prism-code`) hands
// the command to the version the project names (version-pin.mjs). A newer one runs as itself.
const pinned = (await import('../src/version-pin.mjs'));
const pin = pinned.handOffTarget(version, { argv });
const start = pin ? Promise.resolve(pinned.handOff(version, pin, argv)) : main(argv);
start.then(
  (code) => {
    process.exitCode = code;
  },
  (error) => {
    if (error instanceof PrismCodeError) {
      process.stderr.write(`${error.code}: ${error.message}\n`);
    } else if (error instanceof PrismError) {
      process.stderr.write(`${error.code}: ${error.message}\n`);
      if (error.check) process.stderr.write(`check: ${error.check}\n`);
    } else {
      process.stderr.write(`${error?.stack ?? error}\n`);
    }
    // A flag the caller got wrong is usage; every other outcome is the table's.
    process.exitCode = error instanceof VerificationError && error.check === 'policy.invalid' ? 64 : exitCodeFor(error);
  },
).then(() => {
  // A plugin may have something to say about a verb that failed, as the container tool's error-hooks do.
  if (!ran || !process.exitCode) return;
  const messages = errorHookMessages({ command: ran, args: argv.slice(1), exitCode: process.exitCode, builtins: BUILTINS });
  if (messages.length > 0) process.stderr.write(`\nWhat's next:\n${messages.map((m) => `  ${m}\n`).join('')}`);
});
