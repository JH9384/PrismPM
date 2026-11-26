//! Application holo composition and strict validation.
//!
//! Prism writes holo v5, a UORC archive whose ordered objects have the roles
//! [`ROLES_V5`] and whose identities are κ-labels (ADR-017). The modeled
//! physical-v4 reader stays for archives written before v5; nothing writes v4.

use crate::error::PrismError;
use crate::holo::attestation::{self, Attestation};
use crate::holo::canonical::{content_id, encode_value};
use crate::holo::v5;
use prism_stdlib as wire;
use serde::{Deserialize, Serialize};
use std::collections::BTreeMap;

/// Hologram's required application-directory extension.
pub const DIRECTORY_EXTENSION: &str =
    "https://hologram.foundation/extension/application-directory/v1";
/// Prism's producer-provenance extension.
pub const PRISM_EXTENSION: &str = "https://uor.foundation/extension/prismpm-model/v1";

/// All acyclic, pre-archive inputs required to compose one Holo/1 application.
#[derive(Debug, Clone)]
pub struct ApplicationArchiveInput {
    /// Human product name, used only by generated metadata.
    pub application_name: String,
    /// Core-Wasm v1 guest bytes.
    pub guest_wasm: Vec<u8>,
    /// Canonical HOLOVIEW v1 payload.
    pub view_bundle: Vec<u8>,
    /// Canonical non-Holo Prism model document.
    pub model_document: Vec<u8>,
    /// Canonical generated source-manifest bytes, also the Metadata section.
    pub source_manifest: Vec<u8>,
    /// Closed provenance fields excluding kappas computed by this function.
    pub provenance: ArchiveProvenance,
    /// κ of the Prism SDK release the application was built on (the digest
    /// `prismpm.lock` pins for the SDK image), when the project pins one. A v5
    /// holo names it as its basis (ADR-017).
    pub basis: Option<String>,
}

/// Closed pre-archive provenance values.
#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub struct ArchiveProvenance {
    /// LexLean source identity.
    pub source_id: String,
    /// LexLean semantic identity.
    pub semantic_id: String,
    /// LexLean compiler-semantics identity.
    pub compiler_semantics_id: String,
    /// LexLean snapshot identity.
    pub snapshot_id: String,
    /// Generated stdlib semantic identity.
    pub stdlib_semantics_id: String,
    /// SHA-256 of the packaged generated stdlib crate.
    pub prism_stdlib_crate_sha256: String,
    /// Exact LexLean source revision.
    pub lexlean_commit: String,
    /// SHA-256 of the LexLean crate.
    pub lexlean_package_sha256: String,
    /// Exact lean4-prod source revision.
    pub lean4_prod_commit: String,
    /// Pinned independent Hologram Live interoperability-oracle revision.
    pub hologram_live_commit: String,
    /// Pinned independent uor-hologram wire-oracle revision.
    pub uor_hologram_commit: String,
    /// Core-Wasm target profile identity.
    pub target_profile_id: String,
    /// SHA-256 of generated Lean evidence.
    pub lean_manifest_sha256: String,
    /// SHA-256 of LCNF evidence.
    pub lcnf_manifest_sha256: String,
    /// SHA-256 of the generated core source/package closure.
    pub generated_core_sha256: String,
    /// Generated Cargo package name.
    pub cargo_name: String,
    /// Generated Cargo package version.
    pub cargo_version: String,
    /// SHA-256 of the generated `.crate` bytes.
    pub cargo_crate_sha256: String,
    /// Typed View-model identity.
    pub view_model_id: String,
    /// SHA-256 of the generated browser projection.
    pub browser_projection_sha256: String,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "tag", rename_all = "lowercase", deny_unknown_fields)]
enum BrowserProjection {
    None,
    Present { sha256: String },
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(tag = "tag", rename_all = "lowercase", deny_unknown_fields)]
enum ViewBinding {
    None,
    Present {
        view_model_id: String,
        view_content_kappa: String,
        browser_projection: BrowserProjection,
    },
}

/// The exact, closed `prismpm/model-provenance/1` wire value.  It deliberately
/// contains only pre-archive evidence: footer, archive, and attestation
/// identities are computed after these bytes have been embedded.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct ModelProvenanceV1 {
    schema: String,
    model_content_kappa: String,
    model_id: String,
    source_id: String,
    semantic_id: String,
    compiler_semantics_id: String,
    snapshot_id: String,
    stdlib_semantics_id: String,
    prism_stdlib_crate_sha256: String,
    lexlean_commit: String,
    lexlean_package_sha256: String,
    lean4_prod_commit: String,
    hologram_live_commit: String,
    uor_hologram_commit: String,
    target_profile_id: String,
    core_wasm_contract: String,
    lean_manifest_sha256: String,
    lcnf_manifest_sha256: String,
    generated_core_sha256: String,
    cargo_name: String,
    cargo_version: String,
    cargo_crate_sha256: String,
    guest_content_kappa: String,
    view_binding: ViewBinding,
    application_kappa: String,
}

/// Distinct identities returned with a composed archive.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub struct HoloIdentities {
    /// Kappa of the guest layer.
    pub guest_content_kappa: String,
    /// Kappa of the View layer.
    pub view_content_kappa: String,
    /// Kappa of the Prism model blob.
    pub model_content_kappa: String,
    /// Kappa of the canonical application manifest.
    pub application_kappa: String,
    /// Hexadecimal archive footer fingerprint.
    pub archive_fingerprint: String,
    /// Kappa of the complete archive object.
    pub archive_kappa: String,
}

/// Fully composed archive and its extension/evidence payloads.
#[derive(Debug, Clone)]
pub struct GeneratedHolo {
    /// The holo: a v5 UORC archive (ADR-017).
    pub bytes: Vec<u8>,
    /// The manifest object: canonical `prism/holo/5` JSON (the binary
    /// AppManifest in a legacy v4 holo).
    pub application_manifest: Vec<u8>,
    /// Canonical empty CapabilitySet bytes.
    pub capability_request: Vec<u8>,
    /// Canonical application-directory JSON bytes of a legacy v4 holo; empty
    /// for v5, whose manifest names the layers.
    pub directory: Vec<u8>,
    /// Canonical Prism provenance-extension bytes.
    pub prism_extension: Vec<u8>,
    /// All non-interchangeable identities.
    pub identities: HoloIdentities,
}

#[derive(Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct Directory {
    schema_version: u16,
    primary_layer: Option<u32>,
    requires_kappa: String,
    layers: Vec<DirectoryLayer>,
    children: Vec<DirectoryChild>,
    blobs: Vec<DirectoryBlob>,
}

#[derive(Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct DirectoryLayer {
    position: u32,
    kind: String,
    content_kappa: String,
    entry: String,
    contract: Option<String>,
    architecture: Option<String>,
    surface: Option<String>,
    engine: Option<String>,
}

#[derive(Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct DirectoryChild {
    position: u32,
    application_kappa: String,
    capabilities_kappa: String,
}

#[derive(Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
struct DirectoryBlob {
    kappa: String,
    byte_length: u64,
}

/// The `blake3:<hex>` label a legacy physical-v4 archive names its blobs with.
/// Only the v4 reader uses it; nothing writes it (ADR-017).
pub(crate) fn v4_label(bytes: &[u8]) -> String {
    format!("blake3:{}", blake3::hash(bytes).to_hex())
}

fn modeled<T>(value: Result<T, wire::ComputeError>) -> Result<T, PrismError> {
    value.map_err(|error| {
        PrismError::new("PP3003", format!("modeled Holo wire arithmetic: {error:?}"))
    })
}

fn required<T>(value: Option<T>, code: &'static str, message: &str) -> Result<T, PrismError> {
    value.ok_or_else(|| PrismError::new(code, message))
}

fn directory_layers(guest: &str, view: &str) -> Vec<DirectoryLayer> {
    vec![
        DirectoryLayer {
            position: 0,
            kind: "wasm".to_owned(),
            content_kappa: guest.to_owned(),
            entry: "holo_run".to_owned(),
            contract: Some(wire::contractName()),
            architecture: None,
            surface: None,
            engine: None,
        },
        DirectoryLayer {
            position: 1,
            kind: "view".to_owned(),
            content_kappa: view.to_owned(),
            entry: "index.html".to_owned(),
            contract: None,
            architecture: None,
            surface: Some("portable".to_owned()),
            engine: None,
        },
    ]
}

fn digest_is_valid(value: &str) -> bool {
    value.len() == 64
        && value
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase())
}

fn revision_is_valid(value: &str) -> bool {
    value.len() == 40
        && value
            .bytes()
            .all(|byte| byte.is_ascii_hexdigit() && !byte.is_ascii_uppercase())
}

fn validate_provenance(value: &ArchiveProvenance) -> Result<(), PrismError> {
    let digests = [
        &value.source_id,
        &value.semantic_id,
        &value.compiler_semantics_id,
        &value.snapshot_id,
        &value.stdlib_semantics_id,
        &value.prism_stdlib_crate_sha256,
        &value.lexlean_package_sha256,
        &value.target_profile_id,
        &value.lean_manifest_sha256,
        &value.lcnf_manifest_sha256,
        &value.generated_core_sha256,
        &value.cargo_crate_sha256,
        &value.view_model_id,
        &value.browser_projection_sha256,
    ];
    if digests.into_iter().any(|digest| !digest_is_valid(digest))
        || !revision_is_valid(&value.lexlean_commit)
        || !revision_is_valid(&value.lean4_prod_commit)
        || !revision_is_valid(&value.hologram_live_commit)
        || !revision_is_valid(&value.uor_hologram_commit)
        || value.cargo_name.is_empty()
        || value.cargo_version.is_empty()
    {
        return Err(PrismError::new(
            "PP3015",
            "model provenance contains an invalid identity",
        ));
    }
    Ok(())
}

/// Compose a legacy physical-v4 archive. Only tests use it, to hold the v4
/// reader to archives the v4 writer produced; no command writes v4 (ADR-017).
#[cfg(test)]
pub(crate) fn compose_application_v4(
    input: &ApplicationArchiveInput,
) -> Result<GeneratedHolo, PrismError> {
    let content_kappa = v4_label;
    validate_provenance(&input.provenance)?;
    if input.application_name.is_empty()
        || !input.guest_wasm.starts_with(b"\0asm")
        || !input.view_bundle.starts_with(b"HOLOVIEW\0\x01")
        || input.model_document.first() != Some(&b'{')
    {
        return Err(PrismError::new(
            "PP3010",
            "application layers or model document are malformed",
        ));
    }

    let capability_request = wire::emptyCapabilities();
    let capability_kappa = content_kappa(&capability_request);
    let guest_kappa = content_kappa(&input.guest_wasm);
    let view_kappa = content_kappa(&input.view_bundle);
    let model_kappa = content_kappa(&input.model_document);
    let application_manifest = required(
        wire::appManifest(
            capability_kappa.as_bytes().to_vec(),
            guest_kappa.as_bytes().to_vec(),
            view_kappa.as_bytes().to_vec(),
        ),
        "PP3011",
        "modeled application manifest rejected its references",
    )?;
    let application_kappa = content_kappa(&application_manifest);

    let mut blob_rows = [
        (capability_kappa.as_str(), capability_request.as_slice()),
        (guest_kappa.as_str(), input.guest_wasm.as_slice()),
        (model_kappa.as_str(), input.model_document.as_slice()),
        (view_kappa.as_str(), input.view_bundle.as_slice()),
    ];
    blob_rows.sort_by(|left, right| left.0.as_bytes().cmp(right.0.as_bytes()));
    let directory_value = Directory {
        schema_version: 1,
        primary_layer: Some(0),
        requires_kappa: capability_kappa.to_string(),
        layers: directory_layers(&guest_kappa, &view_kappa),
        children: Vec::new(),
        blobs: blob_rows
            .iter()
            .map(|(kappa, bytes)| DirectoryBlob {
                kappa: kappa.to_string(),
                byte_length: bytes.len() as u64,
            })
            .collect(),
    };
    let directory = serde_json::to_vec(&directory_value)
        .map_err(|error| PrismError::new("PP9001", error.to_string()))?;

    let model_id = content_id(&input.model_document);
    let provenance = &input.provenance;
    let prism_extension_value = serde_json::to_value(ModelProvenanceV1 {
        schema: "prismpm/model-provenance/1".to_owned(),
        model_content_kappa: model_kappa.to_string(),
        model_id,
        source_id: provenance.source_id.clone(),
        semantic_id: provenance.semantic_id.clone(),
        compiler_semantics_id: provenance.compiler_semantics_id.clone(),
        snapshot_id: provenance.snapshot_id.clone(),
        stdlib_semantics_id: provenance.stdlib_semantics_id.clone(),
        prism_stdlib_crate_sha256: provenance.prism_stdlib_crate_sha256.clone(),
        lexlean_commit: provenance.lexlean_commit.clone(),
        lexlean_package_sha256: provenance.lexlean_package_sha256.clone(),
        lean4_prod_commit: provenance.lean4_prod_commit.clone(),
        hologram_live_commit: provenance.hologram_live_commit.clone(),
        uor_hologram_commit: provenance.uor_hologram_commit.clone(),
        target_profile_id: provenance.target_profile_id.clone(),
        core_wasm_contract: wire::contractName(),
        lean_manifest_sha256: provenance.lean_manifest_sha256.clone(),
        lcnf_manifest_sha256: provenance.lcnf_manifest_sha256.clone(),
        generated_core_sha256: provenance.generated_core_sha256.clone(),
        cargo_name: provenance.cargo_name.clone(),
        cargo_version: provenance.cargo_version.clone(),
        cargo_crate_sha256: provenance.cargo_crate_sha256.clone(),
        guest_content_kappa: guest_kappa.to_string(),
        view_binding: ViewBinding::Present {
            view_model_id: provenance.view_model_id.clone(),
            view_content_kappa: view_kappa.to_string(),
            browser_projection: BrowserProjection::Present {
                sha256: provenance.browser_projection_sha256.clone(),
            },
        },
        application_kappa: application_kappa.to_string(),
    })
    .map_err(|error| PrismError::new("PP9001", error.to_string()))?;
    let prism_extension = encode_value(&prism_extension_value)?;

    let mut blobs = Vec::with_capacity(4);
    for (kappa, bytes) in blob_rows {
        blobs.push(required(
            wire::contentBlob(kappa.as_bytes().to_vec(), bytes.to_vec()),
            "PP3008",
            "modeled content blob rejected its label",
        )?);
    }
    let [blob0, blob1, blob2, blob3]: [Vec<u8>; 4] = blobs.try_into().map_err(|_| {
        PrismError::new(
            "PP3003",
            "archive does not contain exactly four content blobs",
        )
    })?;
    let body = required(
        modeled(wire::archiveBody(
            application_manifest.clone(),
            input.source_manifest.clone(),
            directory.clone(),
            prism_extension.clone(),
            blob0,
            blob1,
            blob2,
            blob3,
        ))?,
        "PP3003",
        "modeled archive composer rejected the closed Holo/1 content",
    )?;
    let fingerprint = blake3::hash(&body);
    let bytes = required(
        modeled(wire::frameArchive(body, fingerprint.as_bytes().to_vec()))?,
        "PP3001",
        "modeled archive framing rejected body or footer",
    )?;
    let identities = HoloIdentities {
        guest_content_kappa: guest_kappa.to_string(),
        view_content_kappa: view_kappa.to_string(),
        model_content_kappa: model_kappa.to_string(),
        application_kappa: application_kappa.to_string(),
        archive_fingerprint: fingerprint.to_hex().to_string(),
        archive_kappa: content_kappa(&bytes),
    };
    validate_application(&bytes)?;
    Ok(GeneratedHolo {
        bytes,
        application_manifest,
        capability_request,
        directory,
        prism_extension,
        identities,
    })
}

/// Strictly validate an application holo: a v5 UORC archive of [`ROLES_V5`]
/// (plus the attestation object when signed), or a legacy physical-v4 archive
/// of eight rows, or nine when it carries the attestation section.
pub fn validate_application(bytes: &[u8]) -> Result<(), PrismError> {
    parse_application(bytes).map(|_| ())
}

/// Frame a body with the BLAKE3 footer over every byte before it.
fn seal_body(body: Vec<u8>) -> Result<Vec<u8>, PrismError> {
    let fingerprint = blake3::hash(&body);
    required(
        modeled(wire::frameArchive(body, fingerprint.as_bytes().to_vec()))?,
        "PP3001",
        "modeled archive framing rejected body or footer",
    )
}

/// The attestation section's payload, absent for an eight-row archive. The
/// wire model has already checked the row, its name, its position and its line
/// framing.
fn attestation_payload(bytes: &[u8]) -> Result<Option<Vec<u8>>, PrismError> {
    modeled(wire::archiveAttestation(bytes.to_vec()))
}

/// Every bundle of the archive's attestation section, in section order. An
/// archive without the section reports none. Nothing is verified here: a
/// bundle is decoded, its signature is not checked.
pub fn read_attestations(bytes: &[u8]) -> Result<Vec<Attestation>, PrismError> {
    let parsed = parse_application(bytes)?;
    if v5::is_uorc(bytes) {
        return match split_v5(bytes)?.1 {
            None => Ok(Vec::new()),
            Some(payload) => attestation::decode_section(&payload, &parsed.blobs),
        };
    }
    match attestation_payload(bytes)? {
        None => Ok(Vec::new()),
        Some(payload) => attestation::decode_section(&payload, &parsed.blobs),
    }
}

/// A new holo with `bundles` added to its attestation section, creating it
/// when absent: as the last object of a holo v5 or v6, and in key order among
/// the extensions of a canonical v4 holo (ADR-016 §4.2, ADR-019). Every other
/// section keeps its bytes and the seal or footer is recomputed. A legacy v4
/// holo is refused: it is read-only. The input must already validate, and
/// every bundle must be a well-formed line of its own.
pub fn attach_attestations(bytes: &[u8], bundles: &[Vec<u8>]) -> Result<Vec<u8>, PrismError> {
    if bundles.is_empty() {
        return Err(PrismError::new(
            "PP3016",
            "attaching attestations takes at least one bundle",
        ));
    }
    let canonical = canonical_v4_sections(bytes)?;
    if canonical.is_none() && !v5::is_uorc(bytes) {
        return Err(PrismError::new(
            "PP3001",
            "a legacy physical-v4 holo is read-only; re-emit it as canonical v4 (ADR-019), or rebuild it, before signing",
        ));
    }
    let parsed = parse_application(bytes)?;
    let payload = match &canonical {
        Some(sections) => canonical_attestation_payload(sections),
        None => split_v5(bytes)?.1,
    };
    let mut lines: Vec<Vec<u8>> = match payload {
        None => Vec::new(),
        Some(payload) => attestation::decode_section(&payload, &parsed.blobs)?
            .into_iter()
            .map(|bundle| bundle.line)
            .collect(),
    };
    for line in bundles {
        attestation::decode_bundle(lines.len(), line, &parsed.blobs)?;
        if lines.contains(line) {
            return Err(PrismError::new(
                "PP3016",
                "the same bundle bytes are already in the archive",
            ));
        }
        lines.push(line.clone());
    }
    let joined = attestation::join_lines(&lines);
    let signed = match canonical {
        Some(sections) => canonical_v4_with_attestations(sections, Some(joined))?,
        None => {
            let (mut objects, _) = split_v5(bytes)?;
            objects.push(joined);
            // Signing keeps the holo's format: a v6 stays sealed by BLAKE3 (ADR-018).
            let format = v5::format_of(bytes).unwrap_or(v5::Format::V5);
            v5::write_objects_as(format, &objects)
        }
    };
    validate_application(&signed)?;
    Ok(signed)
}

/// The archive without its attestation section. For an archive produced by
/// [`attach_attestations`] from a validated one this is byte-identical to the
/// original, so reproducibility checks compare it rather than the signed file.
/// An archive without the section is returned unchanged.
pub fn strip_attestations(bytes: &[u8]) -> Result<Vec<u8>, PrismError> {
    if let Some(sections) = canonical_v4_sections(bytes)? {
        validate_application(bytes)?;
        if canonical_attestation_payload(&sections).is_none() {
            return Ok(bytes.to_vec());
        }
        return canonical_v4_with_attestations(sections, None);
    }
    if v5::is_uorc(bytes) {
        return match split_v5(bytes)? {
            (_, None) => Ok(bytes.to_vec()),
            (objects, Some(_)) => Ok(v5::write_objects_as(
                v5::format_of(bytes).unwrap_or(v5::Format::V5),
                &objects,
            )),
        };
    }
    validate_application(bytes)?;
    match modeled(wire::archiveStripAttestation(bytes.to_vec()))? {
        None => Ok(bytes.to_vec()),
        Some(body) => seal_body(body),
    }
}

/// Already validated owned wire values shared by archive and release validation.
pub(crate) struct ParsedApplicationArchive {
    pub(crate) application_manifest: Vec<u8>,
    pub(crate) metadata: Vec<u8>,
    pub(crate) prism_extension: Vec<u8>,
    pub(crate) blobs: BTreeMap<String, Vec<u8>>,
    pub(crate) identities: HoloIdentities,
    /// Label of the capability set the application requires.
    pub(crate) capability_kappa: String,
}

struct DecodedWireArchive {
    manifest: Vec<u8>,
    metadata: Vec<u8>,
    directory: Vec<u8>,
    prism_extension: Vec<u8>,
    blobs: BTreeMap<String, Vec<u8>>,
    references: [String; 3],
    fingerprint: String,
}

fn decode_wire_archive(bytes: &[u8]) -> Result<DecodedWireArchive, PrismError> {
    if bytes.starts_with(b"{") || !bytes.starts_with(b"HOLO\x04\0") {
        return Err(PrismError::new(
            "PP3001",
            "a .holo file must be a binary physical-v4 archive",
        ));
    }
    // These modeled accessors reject the complete closed structure before
    // exposing payloads. No host-side table, length or manifest parser exists.
    let body = required(
        modeled(wire::archiveBodyBytes(bytes.to_vec()))?,
        "PP3003",
        "archive structure is not the closed Holo/1 profile",
    )?;
    let footer = required(
        modeled(wire::archiveFooter(bytes.to_vec()))?,
        "PP3001",
        "archive has no modeled footer",
    )?;
    let fingerprint = blake3::hash(&body);
    drop(body);
    if fingerprint.as_bytes().as_slice() != footer.as_slice() {
        return Err(PrismError::new(
            "PP3004",
            "archive footer does not match its body",
        ));
    }
    let section = |index| {
        required(
            modeled(wire::archiveSection(bytes.to_vec(), index))?,
            "PP3003",
            "archive omits a modeled section",
        )
    };
    let manifest = section(0)?;
    let metadata = section(1)?;
    let mut references = Vec::with_capacity(3);
    for index in 0..3 {
        let reference = required(
            modeled(wire::manifestReference(manifest.clone(), index))?,
            "PP3005",
            "manifest omits a modeled reference",
        )?;
        references.push(
            String::from_utf8(reference)
                .map_err(|error| PrismError::new("PP3005", format!("manifest label: {error}")))?,
        );
    }
    let mut seen = BTreeMap::new();
    for index in 4..8 {
        let blob = section(index)?;
        let label = required(
            wire::contentBlobLabel(blob.clone()),
            "PP3008",
            "invalid blob label",
        )?;
        let content = required(
            wire::contentBlobBytes(blob),
            "PP3008",
            "invalid blob payload",
        )?;
        let label = String::from_utf8(label)
            .map_err(|error| PrismError::new("PP3008", format!("blob label: {error}")))?;
        if v4_label(&content) != label || seen.insert(label, content).is_some() {
            return Err(PrismError::new(
                "PP3008",
                "content blob label is duplicate or does not match its bytes",
            ));
        }
    }
    let extension = |index| {
        required(
            modeled(wire::archiveExtension(bytes.to_vec(), index))?,
            "PP3013",
            "archive omits a modeled extension",
        )
    };
    Ok(DecodedWireArchive {
        manifest,
        metadata,
        directory: extension(0)?,
        prism_extension: extension(1)?,
        blobs: seen,
        references: references
            .try_into()
            .map_err(|_| PrismError::new("PP3005", "manifest reference count differs"))?,
        fingerprint: fingerprint.to_hex().to_string(),
    })
}

/// Parse and validate an application holo: v5 (a UORC archive), or a legacy
/// physical-v4 archive, which stays readable but is never written.
pub(crate) fn parse_application(bytes: &[u8]) -> Result<ParsedApplicationArchive, PrismError> {
    if v5::is_uorc(bytes) {
        parse_application_v5(bytes)
    } else if let Some(sections) = canonical_v4_sections(bytes)? {
        parse_application_canonical_v4(bytes, sections)
    } else {
        parse_application_v4(bytes)
    }
}

/// The application's identity (ADR-019 §1): the κ of its canonical AppManifest
/// realization (`https://hologram.foundation/realization/app-manifest`), the
/// same in every container. A legacy v4 holo carries that manifest. For a v5
/// or v6 holo it is derived from the JSON manifest: `requires` names the
/// capability set, the wasm layer the guest and the view layer the view, each
/// by the `blake3:` κ of its bytes. Only a holo `parse_application` accepts is
/// named, and only a layer shape the modeled AppManifest writes.
pub fn application_identity(bytes: &[u8]) -> Result<String, PrismError> {
    Ok(v4_label(&application_manifest(bytes)?))
}

/// The canonical AppManifest bytes whose κ [`application_identity`] returns.
pub(crate) fn application_manifest(bytes: &[u8]) -> Result<Vec<u8>, PrismError> {
    let parsed = parse_application(bytes)?;
    if !v5::is_uorc(bytes) {
        return Ok(parsed.application_manifest);
    }
    let manifest: ManifestV5 = serde_json::from_slice(&parsed.application_manifest)
        .map_err(|error| PrismError::new("PP3012", format!("holo manifest: {error}")))?;
    let blob = |kappa: &str| {
        parsed.blobs.get(kappa).ok_or_else(|| {
            PrismError::new(
                "PP3011",
                format!("the manifest names {kappa}, which is not an object of the holo"),
            )
        })
    };
    app_manifest_of(
        &manifest.layers,
        blob(&parsed.capability_kappa)?,
        blob(&parsed.identities.guest_content_kappa)?,
        blob(&parsed.identities.view_content_kappa)?,
    )
}

/// The modeled AppManifest of an application whose `layers` are a core-Wasm v1
/// guest entered at `holo_run` then a portable view entered at `index.html`:
/// the one layer shape `Foundation.Holo.V1.Wire.appManifest` writes. Any other
/// shape has no AppManifest form yet and is refused.
pub(crate) fn app_manifest_of(
    layers: &[LayerV5],
    capabilities: &[u8],
    guest: &[u8],
    view: &[u8],
) -> Result<Vec<u8>, PrismError> {
    let (wasm_layer, view_layer) = match layers {
        [wasm, view] if wasm.kind == "wasm" && view.kind == "view" => (wasm, view),
        _ => {
            return Err(PrismError::new(
                "PP3011",
                "the manifest does not hold one wasm layer then one view layer, the AppManifest layer shape",
            ))
        }
    };
    let contract = wasm_layer.contract.as_deref().unwrap_or("");
    if contract != V5_GUEST_CONTRACTS[0].0 || wasm_layer.entry != V5_GUEST_CONTRACTS[0].1 {
        return Err(PrismError::new(
            "PP3011",
            format!(
                "a {contract} guest entered at {} has no AppManifest form yet; only {} entered at {} does",
                wasm_layer.entry, V5_GUEST_CONTRACTS[0].0, V5_GUEST_CONTRACTS[0].1
            ),
        ));
    }
    if view_layer.entry != "index.html" || view_layer.surface.as_deref() != Some("portable") {
        return Err(PrismError::new(
            "PP3011",
            "only a view entered at index.html on the portable surface has an AppManifest form",
        ));
    }
    required(
        wire::appManifest(
            v4_label(capabilities).into_bytes(),
            v4_label(guest).into_bytes(),
            v4_label(view).into_bytes(),
        ),
        "PP3011",
        "modeled application manifest rejected its references",
    )
}

fn parse_application_v4(bytes: &[u8]) -> Result<ParsedApplicationArchive, PrismError> {
    let content_kappa = v4_label;
    let decoded = decode_wire_archive(bytes)?;
    let manifest_bytes = &decoded.manifest;
    let [requires, guest, view] = &decoded.references;
    let seen = &decoded.blobs;
    let declared: Directory = serde_json::from_slice(&decoded.directory)
        .map_err(|error| PrismError::new("PP3012", format!("directory: {error}")))?;
    let expected_blobs = seen
        .iter()
        .map(|(label, content)| DirectoryBlob {
            kappa: label.clone(),
            byte_length: content.len() as u64,
        })
        .collect::<Vec<_>>();
    if declared.schema_version != 1
        || declared.primary_layer != Some(0)
        || declared.requires_kappa != *requires
        || declared.layers != directory_layers(guest, view)
        || declared.children != Vec::<DirectoryChild>::new()
        || declared.blobs != expected_blobs
        || serde_json::to_vec(&declared)
            .map_err(|error| PrismError::new("PP3012", error.to_string()))?
            != decoded.directory
    {
        return Err(PrismError::new(
            "PP3012",
            "application directory disagrees with manifest or blobs",
        ));
    }
    let provenance: ModelProvenanceV1 = serde_json::from_slice(&decoded.prism_extension)
        .map_err(|error| PrismError::new("PP3015", format!("Prism extension: {error}")))?;
    let (view_model_id, view_content_kappa, browser_sha256) = match &provenance.view_binding {
        ViewBinding::Present {
            view_model_id,
            view_content_kappa,
            browser_projection: BrowserProjection::Present { sha256 },
        } => (view_model_id, view_content_kappa, sha256),
        _ => {
            return Err(PrismError::new(
                "PP3015",
                "portable View applications require a bound browser projection",
            ));
        }
    };
    let model_bytes = seen.get(&provenance.model_content_kappa);
    let guest_bytes = seen.get(&provenance.guest_content_kappa);
    let view_bytes = seen.get(view_content_kappa);
    let digest_fields = [
        &provenance.model_id,
        &provenance.source_id,
        &provenance.semantic_id,
        &provenance.compiler_semantics_id,
        &provenance.snapshot_id,
        &provenance.stdlib_semantics_id,
        &provenance.prism_stdlib_crate_sha256,
        &provenance.lexlean_package_sha256,
        &provenance.target_profile_id,
        &provenance.lean_manifest_sha256,
        &provenance.lcnf_manifest_sha256,
        &provenance.generated_core_sha256,
        &provenance.cargo_crate_sha256,
        view_model_id,
        browser_sha256,
    ];
    if provenance.schema != "prismpm/model-provenance/1"
        || provenance.core_wasm_contract != wire::contractName()
        || provenance.application_kappa != content_kappa(manifest_bytes)
        || provenance.guest_content_kappa != *guest
        || *view_content_kappa != *view
        || model_bytes.is_none()
        || guest_bytes.is_none_or(|bytes| !bytes.starts_with(b"\0asm"))
        || view_bytes.is_none_or(|bytes| !bytes.starts_with(b"HOLOVIEW\0\x01"))
        || model_bytes.is_none_or(|bytes| content_id(bytes) != provenance.model_id)
        || digest_fields
            .into_iter()
            .any(|digest| !digest_is_valid(digest))
        || !revision_is_valid(&provenance.lexlean_commit)
        || !revision_is_valid(&provenance.lean4_prod_commit)
        || !revision_is_valid(&provenance.hologram_live_commit)
        || !revision_is_valid(&provenance.uor_hologram_commit)
        || provenance.cargo_name.is_empty()
        || provenance.cargo_version.is_empty()
        || [requires, guest, view, &provenance.model_content_kappa]
            .into_iter()
            .collect::<std::collections::BTreeSet<_>>()
            != seen.keys().collect::<std::collections::BTreeSet<_>>()
        || encode_value(
            &serde_json::to_value(&provenance)
                .map_err(|error| PrismError::new("PP3015", error.to_string()))?,
        )? != decoded.prism_extension
    {
        return Err(PrismError::new(
            "PP3015",
            "Prism provenance is missing or disagrees with archive content",
        ));
    }
    let identities = HoloIdentities {
        guest_content_kappa: guest.clone(),
        view_content_kappa: view.clone(),
        model_content_kappa: provenance.model_content_kappa,
        application_kappa: content_kappa(manifest_bytes),
        archive_fingerprint: decoded.fingerprint,
        archive_kappa: content_kappa(bytes),
    };
    Ok(ParsedApplicationArchive {
        application_manifest: decoded.manifest,
        metadata: decoded.metadata,
        prism_extension: decoded.prism_extension,
        blobs: decoded.blobs,
        identities,
        capability_kappa: requires.clone(),
    })
}

// ---------------------------------------------------------------------------
// Holo v5 (ADR-017): the application is a UORC archive of ordered objects.
// ---------------------------------------------------------------------------

/// Schema of the v5 application manifest, object 0.
pub const MANIFEST_SCHEMA_V5: &str = "prism/holo/5";
/// Schema of the v5 model provenance, object 2. Its kappa fields are κ-labels.
pub(crate) const PROVENANCE_SCHEMA_V5: &str = "prismpm/model-provenance/2";
/// Schema of the v6 application manifest (ADR-018): v5's, with every κ a
/// `blake3:` label.
pub const MANIFEST_SCHEMA_V6: &str = "prism/holo/6";
/// Schema of the v6 model provenance: v5's, with every κ a `blake3:` label.
pub(crate) const PROVENANCE_SCHEMA_V6: &str = "prismpm/model-provenance/3";
/// The provenance of a holo v6 that prism-code built with nothing compiled:
/// its guest is the evaluator guest with the model's program linked in.
pub(crate) const EVALUATOR_PROVENANCE_SCHEMA: &str = "prismpm/evaluator-provenance/1";
/// The one builder an evaluator provenance names.
const EVALUATOR_BUILDER: &str = "prism-code/evaluator-guest/1";

/// What an evaluator build tested, not proved.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct EvaluatorVectors {
    pub(crate) compared: u64,
    pub(crate) replayed: u64,
}

/// What built an evaluator holo, and what it built.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct EvaluatorBuilder {
    pub(crate) evaluator_guest: String,
    pub(crate) guest: String,
    pub(crate) model: String,
    pub(crate) name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) snapshot: Option<String>,
    pub(crate) vectors: EvaluatorVectors,
    pub(crate) view: String,
}

/// The view an evaluator holo carries: written from the model's view, with no
/// browser projection and no view model to name.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct EvaluatorViewBinding {
    pub(crate) tag: String,
    pub(crate) view_content_kappa: String,
}

/// The exact, closed `prismpm/evaluator-provenance/1` wire value.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct EvaluatorProvenanceV1 {
    pub(crate) schema: String,
    pub(crate) application_kappa: String,
    pub(crate) builder: EvaluatorBuilder,
    pub(crate) cargo_name: String,
    pub(crate) cargo_version: String,
    pub(crate) compiler_semantics_id: String,
    pub(crate) core_wasm_contract: String,
    pub(crate) guest_content_kappa: String,
    pub(crate) model_content_kappa: String,
    pub(crate) model_id: String,
    pub(crate) semantic_id: String,
    pub(crate) source_id: String,
    pub(crate) view_binding: EvaluatorViewBinding,
}

/// The objects an evaluator provenance must name, as the archive holds them.
pub(crate) struct EvaluatorObjects<'a> {
    pub(crate) contract: &'a str,
    pub(crate) application_kappa: &'a str,
    pub(crate) guest_kappa: &'a str,
    pub(crate) view_kappa: &'a str,
    pub(crate) model_kappa: &'a str,
    pub(crate) snapshot_kappa: Option<&'a str>,
    pub(crate) guest: &'a [u8],
    pub(crate) view: &'a [u8],
    pub(crate) model: &'a [u8],
}

fn label_is_valid(value: &str) -> bool {
    value.strip_prefix("blake3:").is_some_and(digest_is_valid)
}

/// Whether a provenance object names the evaluator schema; read from its JSON, so
/// a reader picks the shape before it decodes one.
pub(crate) fn is_evaluator_provenance(bytes: &[u8]) -> bool {
    serde_json::from_slice::<serde_json::Value>(bytes)
        .ok()
        .and_then(|value| {
            value
                .get("schema")
                .and_then(|s| s.as_str())
                .map(str::to_owned)
        })
        .as_deref()
        == Some(EVALUATOR_PROVENANCE_SCHEMA)
}

/// Decode an evaluator provenance and hold it to the archive: canonical, the
/// objects in their roles, the builder naming the same guest, model, view and
/// carried snapshot, the model's id its sha256, and every identity well formed.
pub(crate) fn evaluator_provenance(
    bytes: &[u8],
    objects: &EvaluatorObjects<'_>,
) -> Result<EvaluatorProvenanceV1, String> {
    let provenance: EvaluatorProvenanceV1 = serde_json::from_slice(bytes)
        .map_err(|error| format!("the evaluator provenance does not have its shape: {error}"))?;
    let mut problems = Vec::new();
    if provenance.schema != EVALUATOR_PROVENANCE_SCHEMA {
        problems.push(format!("the schema is {}", provenance.schema));
    }
    if encode_json(&provenance).ok().as_deref() != Some(bytes) {
        problems.push("it is not canonical JSON".to_owned());
    }
    let builder = &provenance.builder;
    for (what, recorded, actual) in [
        (
            "core_wasm_contract",
            provenance.core_wasm_contract.as_str(),
            objects.contract,
        ),
        (
            "application_kappa",
            &provenance.application_kappa,
            objects.application_kappa,
        ),
        (
            "guest_content_kappa",
            &provenance.guest_content_kappa,
            objects.guest_kappa,
        ),
        (
            "model_content_kappa",
            &provenance.model_content_kappa,
            objects.model_kappa,
        ),
        (
            "view_binding.view_content_kappa",
            &provenance.view_binding.view_content_kappa,
            objects.view_kappa,
        ),
        ("builder.guest", &builder.guest, objects.guest_kappa),
        ("builder.model", &builder.model, objects.model_kappa),
        ("builder.view", &builder.view, objects.view_kappa),
    ] {
        if recorded != actual {
            problems.push(format!("{what} {recorded} is not the archive's {actual}"));
        }
    }
    if let Some(carried) = objects.snapshot_kappa {
        if builder.snapshot.as_deref() != Some(carried) {
            problems.push(format!(
                "builder.snapshot does not name the carried snapshot {carried}"
            ));
        }
    }
    if provenance.view_binding.tag != "present" {
        problems.push("view_binding.tag is not present".to_owned());
    }
    if builder.name != EVALUATOR_BUILDER {
        problems.push(format!("builder.name is not {EVALUATOR_BUILDER}"));
    }
    if builder.vectors.replayed == 0 {
        problems.push("builder.vectors.replayed is 0".to_owned());
    }
    if !label_is_valid(&builder.evaluator_guest)
        || builder
            .snapshot
            .as_deref()
            .is_some_and(|label| !label_is_valid(label))
    {
        problems.push("a builder label is not blake3: and 64 lowercase hex".to_owned());
    }
    if [
        &provenance.model_id,
        &provenance.semantic_id,
        &provenance.source_id,
        &provenance.compiler_semantics_id,
    ]
    .into_iter()
    .any(|digest| !digest_is_valid(digest))
    {
        problems.push("an identity is not 64 lowercase hex".to_owned());
    }
    if content_id(objects.model) != provenance.model_id {
        problems.push("model_id is not the model document's sha256".to_owned());
    }
    if !objects.guest.starts_with(b"\0asm") || !objects.view.starts_with(b"HOLOVIEW\0\x01") {
        problems.push("the guest or the view is not of its kind".to_owned());
    }
    if provenance.cargo_name.is_empty() || provenance.cargo_version.is_empty() {
        problems.push("cargo_name or cargo_version is empty".to_owned());
    }
    if problems.is_empty() {
        Ok(provenance)
    } else {
        Err(format!(
            "the evaluator provenance disagrees with the archive: {}",
            problems.join("; ")
        ))
    }
}

/// The manifest and provenance schemas of a holo of `format`.
pub(crate) fn schemas_of(format: v5::Format) -> (&'static str, &'static str) {
    match format {
        v5::Format::V5 => (MANIFEST_SCHEMA_V5, PROVENANCE_SCHEMA_V5),
        v5::Format::V6 => (MANIFEST_SCHEMA_V6, PROVENANCE_SCHEMA_V6),
    }
}
/// Roles of the ordered objects of a v5 application holo, in archive order.
/// An eighth object, [`ROLE_ATTESTATIONS`], is present only when signed.
pub const ROLES_V5: [&str; 7] = [
    "manifest",
    "source-manifest",
    "provenance",
    "capabilities",
    "guest",
    "view",
    "model",
];
/// Role of the optional last object: attestation bundles, one per line.
pub const ROLE_ATTESTATIONS: &str = "attestations";
/// A holo v6's optional objects after `model`, in this order, each present when
/// the manifest's `objects` rows list it (ADR-018): the model's LexLean semantic
/// snapshot, and its sources. The attestations object, when present, follows them.
pub const OPTIONAL_ROLES_V6: [&str; 2] = ["snapshot", "sources"];
/// The source manifest's row that names the snapshot.
const SNAPSHOT_SOURCE_KIND: &str = "lexlean-semantic-snapshot";
/// The schema of a sources object's index, object 0 of its nested container.
const SOURCES_SCHEMA: &str = "prism/model-sources/1";
/// The decode budget of a sources object: one index and up to 4096 files.
const SOURCES_BUDGET: v5::Budget = v5::Budget {
    objects: 4097,
    bytes: 1 << 28,
};

/// The optional roles a v6 manifest's `objects` rows list, in
/// [`OPTIONAL_ROLES_V6`] order; none for a v5 or a manifest that does not read.
pub(crate) fn optional_roles(format: v5::Format, manifest: &[u8]) -> Vec<&'static str> {
    if format != v5::Format::V6 {
        return Vec::new();
    }
    let listed = serde_json::from_slice::<serde_json::Value>(manifest)
        .ok()
        .and_then(|value| {
            value
                .get("objects")
                .and_then(|rows| rows.as_array())
                .cloned()
        })
        .unwrap_or_default();
    OPTIONAL_ROLES_V6
        .iter()
        .copied()
        .filter(|role| {
            listed
                .iter()
                .any(|row| row.get("role").and_then(|r| r.as_str()) == Some(*role))
        })
        .collect()
}

/// Whether a sources path is one that decides the model: forward-slashed,
/// confined, and one of `prism.toml`, `lexlean.toml`, `lexlean.lock`, the Lake
/// workspace LexLean needs to run again (`lakefile.toml`, `lean-toolchain`,
/// `lake-manifest.json`),
/// `src/**/*.lex.tex` or `language/**`.
pub(crate) fn is_source_path(path: &str) -> bool {
    if path.is_empty()
        || path.len() > 1024
        || path.contains('\\')
        || path.chars().any(char::is_control)
    {
        return false;
    }
    let parts: Vec<&str> = path.split('/').collect();
    if parts.iter().any(|part| matches!(*part, "" | "." | "..")) {
        return false;
    }
    if matches!(
        path,
        "prism.toml"
            | "lexlean.toml"
            | "lexlean.lock"
            | "lakefile.toml"
            | "lean-toolchain"
            | "lake-manifest.json"
    ) {
        return true;
    }
    if parts[0] == "src"
        && parts.len() >= 2
        && path.ends_with(".lex.tex")
        && parts[parts.len() - 1] != ".lex.tex"
    {
        return true;
    }
    parts[0] == "language" && parts.len() >= 2
}

/// The problem with a holo v6's sources object, or `None` when it holds: a
/// sealed v6 container whose object 0 is the canonical `prism/model-sources/1`
/// index, every path confined to the stated set, unique and sorted by its
/// bytes, and every file's κ and length those of the object at its place.
pub(crate) fn sources_problem(bytes: &[u8]) -> Option<String> {
    if v5::format_of(bytes) != Some(v5::Format::V6) {
        return Some("the sources object is not a holo v6 container".to_owned());
    }
    let objects = match v5::read_objects(bytes, SOURCES_BUDGET) {
        Ok(objects) => objects,
        Err(error) => {
            return Some(format!(
                "the sources object does not read: {}",
                error.message
            ))
        }
    };
    let Ok(index) = serde_json::from_slice::<serde_json::Value>(objects[0]) else {
        return Some("the sources index is not JSON".to_owned());
    };
    let canonical = encode_value(&index).ok();
    if canonical.as_deref() != Some(objects[0])
        || index.get("schema").and_then(|s| s.as_str()) != Some(SOURCES_SCHEMA)
        || index.as_object().map(|o| o.len()) != Some(2)
    {
        return Some(format!(
            "the sources index is not canonical {SOURCES_SCHEMA}"
        ));
    }
    let Some(files) = index.get("files").and_then(|f| f.as_array()) else {
        return Some(format!(
            "the sources index is not canonical {SOURCES_SCHEMA}"
        ));
    };
    if files.is_empty() {
        return Some("the sources index lists no file".to_owned());
    }
    if files.len() != objects.len() - 1 {
        return Some(
            "the sources index and the container hold different numbers of files".to_owned(),
        );
    }
    let mut previous: Option<&str> = None;
    for (i, file) in files.iter().enumerate() {
        let shape = file.as_object().is_some_and(|row| {
            row.len() == 3
                && row.contains_key("path")
                && row.contains_key("kappa")
                && row.contains_key("length")
        });
        let path = file.get("path").and_then(|p| p.as_str());
        let (true, Some(path)) = (shape, path) else {
            return Some(format!("sources file {i} is not {{ path, kappa, length }}"));
        };
        if !is_source_path(path) {
            return Some(format!(
                "sources file {path:?} is not a file that decides the model"
            ));
        }
        if previous.is_some_and(|before| before >= path) {
            return Some("the sources paths are not unique and sorted by their bytes".to_owned());
        }
        previous = Some(path);
        let content = objects[i + 1];
        if file.get("kappa").and_then(|k| k.as_str())
            != Some(v5::label(v5::Format::V6, content).as_str())
            || file.get("length").and_then(|l| l.as_u64()) != Some(content.len() as u64)
        {
            return Some(format!(
                "sources file {path} is not the bytes the index names"
            ));
        }
    }
    None
}

/// The problem with a holo v6's snapshot object, or `None`: its sha256 is the
/// source manifest's `lexlean-semantic-snapshot` row.
pub(crate) fn snapshot_problem(source_manifest: &[u8], snapshot: &[u8]) -> Option<String> {
    let row = serde_json::from_slice::<serde_json::Value>(source_manifest)
        .ok()
        .and_then(|value| value.get("files").and_then(|f| f.as_array()).cloned())
        .and_then(|files| {
            files.into_iter().find(|file| {
                file.get("kind").and_then(|k| k.as_str()) == Some(SNAPSHOT_SOURCE_KIND)
            })
        });
    match row
        .as_ref()
        .and_then(|row| row.get("sha256"))
        .and_then(|s| s.as_str())
    {
        None => Some(format!(
            "the holo carries a snapshot, and its source manifest names no {SNAPSHOT_SOURCE_KIND}"
        )),
        Some(sha256) if sha256 != content_id(snapshot) => Some(format!(
            "the snapshot object's sha256 is not the source manifest's {SNAPSHOT_SOURCE_KIND}"
        )),
        Some(_) => None,
    }
}
pub(crate) const CONTENT_OBJECTS: std::ops::Range<usize> = 3..7;

/// Object 0 of a v5 holo: what the application is and what each object is.
/// It replaces v4's binary AppManifest and its application directory, which
/// both restated the same references.
#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct ManifestV5 {
    pub(crate) schema: String,
    pub(crate) name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) basis: Option<String>,
    pub(crate) requires: String,
    pub(crate) layers: Vec<LayerV5>,
    pub(crate) objects: Vec<ObjectV5>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct LayerV5 {
    pub(crate) kind: String,
    pub(crate) kappa: String,
    pub(crate) entry: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) contract: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub(crate) surface: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize, PartialEq, Eq)]
#[serde(deny_unknown_fields)]
pub(crate) struct ObjectV5 {
    pub(crate) role: String,
    pub(crate) kappa: String,
    pub(crate) length: u64,
}

/// The guest contracts a holo v5 may name, each with the export its wasm
/// layer is entered at: format revision 2026-10-23 admits the stateless world,
/// and 2026-11-18 adds the session world (#629) and the checkpoint world
/// (HO-47). `sdk/npm/spec/constants.mjs`, `FORMAT_REVISIONS`.
pub(crate) const V5_GUEST_CONTRACTS: [(&str, &str); 3] = [
    ("hologram:guest/core-wasm@1", "holo_run"),
    ("hologram:guest/core-wasm@2", "holo_step"),
    ("hologram:guest/core-wasm@3", "holo_step"),
];

/// The export a guest of `contract` is entered at, or `None` for a contract no
/// revision of holo v5 admits.
pub(crate) fn v5_entry(contract: &str) -> Option<&'static str> {
    V5_GUEST_CONTRACTS
        .iter()
        .find(|(known, _)| *known == contract)
        .map(|(_, entry)| *entry)
}

/// The wasm and view layers of a holo v5 whose guest of `contract` and whose
/// view are named by these κ. A contract no revision admits is laid out as the
/// stateless world's, so a manifest naming it never matches.
pub(crate) fn layers_v5(guest: &str, view: &str, contract: &str) -> Vec<LayerV5> {
    let (contract, entry) = match v5_entry(contract) {
        Some(entry) => (contract.to_owned(), entry),
        None => (wire::contractName(), "holo_run"),
    };
    vec![
        LayerV5 {
            kind: "wasm".to_owned(),
            kappa: guest.to_owned(),
            entry: entry.to_owned(),
            contract: Some(contract),
            surface: None,
        },
        LayerV5 {
            kind: "view".to_owned(),
            kappa: view.to_owned(),
            entry: "index.html".to_owned(),
            contract: None,
            surface: Some("portable".to_owned()),
        },
    ]
}

/// The guest contract the first (wasm) layer of a v5 manifest declares, or the
/// empty string when it declares none.
pub(crate) fn declared_contract(layers: &[LayerV5]) -> String {
    layers
        .first()
        .and_then(|layer| layer.contract.clone())
        .unwrap_or_default()
}

pub(crate) fn encode_json<T: Serialize>(value: &T) -> Result<Vec<u8>, PrismError> {
    encode_value(
        &serde_json::to_value(value)
            .map_err(|error| PrismError::new("PP9001", error.to_string()))?,
    )
}

/// Compose one deterministic, self-contained Wasm + portable-View application
/// as a holo v5: a UORC archive whose ordered objects are [`ROLES_V5`].
pub fn compose_application(input: &ApplicationArchiveInput) -> Result<GeneratedHolo, PrismError> {
    compose_application_as(v5::Format::V5, input)
}

/// Compose the application as a holo of `format`: v5 (ADR-017), or v6
/// (ADR-018), whose seal is BLAKE3 and whose every κ is a `blake3:` label.
pub fn compose_application_as(
    format: v5::Format,
    input: &ApplicationArchiveInput,
) -> Result<GeneratedHolo, PrismError> {
    let content_kappa = |bytes: &[u8]| v5::label(format, bytes);
    let (manifest_schema, provenance_schema) = schemas_of(format);
    validate_provenance(&input.provenance)?;
    if input.application_name.is_empty()
        || !input.guest_wasm.starts_with(b"\0asm")
        || !input.view_bundle.starts_with(b"HOLOVIEW\0\x01")
        || input.model_document.first() != Some(&b'{')
        || input
            .basis
            .as_deref()
            // The basis names the SDK image by its OCI digest, so it is `sha256:` in either format (ADR-018 §3).
            .is_some_and(|basis| !v5::is_kappa(basis))
    {
        return Err(PrismError::new(
            "PP3010",
            "application layers, model document or basis are malformed",
        ));
    }
    let capability_request = wire::emptyCapabilities();
    let contents: [&[u8]; 4] = [
        &capability_request,
        &input.guest_wasm,
        &input.view_bundle,
        &input.model_document,
    ];
    let [capability_kappa, guest_kappa, view_kappa, model_kappa] = contents.map(&content_kappa);
    let object_row = |role: &str, bytes: &[u8]| ObjectV5 {
        role: role.to_owned(),
        kappa: content_kappa(bytes),
        length: bytes.len() as u64,
    };
    // The manifest lists the objects that do not depend on it. The provenance
    // object names the manifest's κ, so the manifest cannot name it back.
    let mut objects = vec![object_row("source-manifest", &input.source_manifest)];
    for (role, bytes) in ROLES_V5[CONTENT_OBJECTS].iter().zip(contents) {
        objects.push(object_row(role, bytes));
    }
    let manifest = encode_json(&ManifestV5 {
        schema: manifest_schema.to_owned(),
        name: input.application_name.clone(),
        basis: input.basis.clone(),
        requires: capability_kappa.clone(),
        layers: layers_v5(&guest_kappa, &view_kappa, &wire::contractName()),
        objects,
    })?;
    let application_kappa = content_kappa(&manifest);
    let provenance = &input.provenance;
    let prism_extension = encode_json(&ModelProvenanceV1 {
        schema: provenance_schema.to_owned(),
        model_content_kappa: model_kappa.clone(),
        model_id: content_id(&input.model_document),
        source_id: provenance.source_id.clone(),
        semantic_id: provenance.semantic_id.clone(),
        compiler_semantics_id: provenance.compiler_semantics_id.clone(),
        snapshot_id: provenance.snapshot_id.clone(),
        stdlib_semantics_id: provenance.stdlib_semantics_id.clone(),
        prism_stdlib_crate_sha256: provenance.prism_stdlib_crate_sha256.clone(),
        lexlean_commit: provenance.lexlean_commit.clone(),
        lexlean_package_sha256: provenance.lexlean_package_sha256.clone(),
        lean4_prod_commit: provenance.lean4_prod_commit.clone(),
        hologram_live_commit: provenance.hologram_live_commit.clone(),
        uor_hologram_commit: provenance.uor_hologram_commit.clone(),
        target_profile_id: provenance.target_profile_id.clone(),
        core_wasm_contract: wire::contractName(),
        lean_manifest_sha256: provenance.lean_manifest_sha256.clone(),
        lcnf_manifest_sha256: provenance.lcnf_manifest_sha256.clone(),
        generated_core_sha256: provenance.generated_core_sha256.clone(),
        cargo_name: provenance.cargo_name.clone(),
        cargo_version: provenance.cargo_version.clone(),
        cargo_crate_sha256: provenance.cargo_crate_sha256.clone(),
        guest_content_kappa: guest_kappa.clone(),
        view_binding: ViewBinding::Present {
            view_model_id: provenance.view_model_id.clone(),
            view_content_kappa: view_kappa.clone(),
            browser_projection: BrowserProjection::Present {
                sha256: provenance.browser_projection_sha256.clone(),
            },
        },
        application_kappa: application_kappa.clone(),
    })?;
    let bytes = v5::write_objects_as(
        format,
        &[
            manifest.as_slice(),
            &input.source_manifest,
            &prism_extension,
            &capability_request,
            &input.guest_wasm,
            &input.view_bundle,
            &input.model_document,
        ],
    );
    let identities = HoloIdentities {
        guest_content_kappa: guest_kappa,
        view_content_kappa: view_kappa,
        model_content_kappa: model_kappa,
        application_kappa,
        archive_fingerprint: seal_hex(&bytes),
        archive_kappa: content_kappa(&bytes),
    };
    validate_application(&bytes)?;
    Ok(GeneratedHolo {
        bytes,
        application_manifest: manifest,
        capability_request,
        directory: Vec::new(),
        prism_extension,
        identities,
    })
}

/// The UORC seal of a v5 archive in lowercase hex: its integrity fingerprint.
fn seal_hex(bytes: &[u8]) -> String {
    bytes[bytes.len() - v5::SEAL..]
        .iter()
        .map(|byte| format!("{byte:02x}"))
        .collect()
}

fn parse_application_v5(bytes: &[u8]) -> Result<ParsedApplicationArchive, PrismError> {
    // A holo v6 is a holo v5 whose seal is BLAKE3 and whose every κ is `blake3:` (ADR-018).
    let format = v5::format_of(bytes).unwrap_or(v5::Format::V5);
    let content_kappa = |bytes: &[u8]| v5::label(format, bytes);
    let (manifest_schema, provenance_schema) = schemas_of(format);
    let objects = v5::read_objects(bytes, v5::APPLICATION_BUDGET)?;
    // A v6 may carry the optional snapshot and sources after `model`; its manifest's rows say which (ADR-018).
    let optional = objects
        .first()
        .map(|manifest| optional_roles(format, manifest))
        .unwrap_or_default();
    let base = ROLES_V5.len() + optional.len();
    if objects.len() != base && objects.len() != base + 1 {
        return Err(PrismError::new(
            "PP3003",
            format!(
                "a v{} application holo holds {} objects, or {} when signed; this one holds {}",
                format.number(),
                base,
                base + 1,
                objects.len()
            ),
        ));
    }
    let manifest_bytes = objects[0];
    let manifest: ManifestV5 = serde_json::from_slice(manifest_bytes)
        .map_err(|error| PrismError::new("PP3012", format!("holo manifest: {error}")))?;
    let [capabilities, guest, view, model] = [objects[3], objects[4], objects[5], objects[6]];
    let [capability_kappa, guest_kappa, view_kappa, model_kappa] =
        [capabilities, guest, view, model].map(&content_kappa);
    let mut expected_objects = vec![ObjectV5 {
        role: "source-manifest".to_owned(),
        kappa: content_kappa(objects[1]),
        length: objects[1].len() as u64,
    }];
    for (role, bytes) in ROLES_V5[CONTENT_OBJECTS]
        .iter()
        .zip([capabilities, guest, view, model])
    {
        expected_objects.push(ObjectV5 {
            role: (*role).to_owned(),
            kappa: content_kappa(bytes),
            length: bytes.len() as u64,
        });
    }
    for (i, role) in optional.iter().enumerate() {
        let bytes = objects[ROLES_V5.len() + i];
        expected_objects.push(ObjectV5 {
            role: (*role).to_owned(),
            kappa: content_kappa(bytes),
            length: bytes.len() as u64,
        });
    }
    if manifest.schema != manifest_schema
        || manifest.name.is_empty()
        || manifest
            .basis
            .as_deref()
            // The basis names the SDK image by its OCI digest, so it is `sha256:` in either format (ADR-018 §3).
            .is_some_and(|basis| !v5::is_kappa(basis))
        || manifest.requires != capability_kappa
        || manifest.layers
            != layers_v5(
                &guest_kappa,
                &view_kappa,
                &declared_contract(&manifest.layers),
            )
        || manifest.objects != expected_objects
        || encode_json(&manifest)? != manifest_bytes
    {
        return Err(PrismError::new(
            "PP3012",
            "holo manifest disagrees with the archive's objects or is not canonical",
        ));
    }
    let application_kappa = content_kappa(manifest_bytes);
    // A v6 built with nothing compiled names the evaluator that built it (ADR-018).
    if format == v5::Format::V6 && is_evaluator_provenance(objects[2]) {
        let snapshot_kappa = optional
            .iter()
            .position(|role| *role == "snapshot")
            .map(|i| content_kappa(objects[ROLES_V5.len() + i]));
        let contract = declared_contract(&manifest.layers);
        evaluator_provenance(
            objects[2],
            &EvaluatorObjects {
                contract: &contract,
                application_kappa: &application_kappa,
                guest_kappa: &guest_kappa,
                view_kappa: &view_kappa,
                model_kappa: &model_kappa,
                snapshot_kappa: snapshot_kappa.as_deref(),
                guest,
                view,
                model,
            },
        )
        .map_err(|problem| PrismError::new("PP3015", problem))?;
    } else {
        let provenance: ModelProvenanceV1 = serde_json::from_slice(objects[2])
            .map_err(|error| PrismError::new("PP3015", format!("model provenance: {error}")))?;
        let (view_model_id, browser_sha256) = match &provenance.view_binding {
            ViewBinding::Present {
                view_model_id,
                view_content_kappa,
                browser_projection: BrowserProjection::Present { sha256 },
            } if *view_content_kappa == view_kappa => (view_model_id, sha256),
            _ => {
                return Err(PrismError::new(
                    "PP3015",
                    "portable View applications require a bound browser projection of the view object",
                ));
            }
        };
        let digest_fields = [
            &provenance.model_id,
            &provenance.source_id,
            &provenance.semantic_id,
            &provenance.compiler_semantics_id,
            &provenance.snapshot_id,
            &provenance.stdlib_semantics_id,
            &provenance.prism_stdlib_crate_sha256,
            &provenance.lexlean_package_sha256,
            &provenance.target_profile_id,
            &provenance.lean_manifest_sha256,
            &provenance.lcnf_manifest_sha256,
            &provenance.generated_core_sha256,
            &provenance.cargo_crate_sha256,
            view_model_id,
            browser_sha256,
        ];
        if provenance.schema != provenance_schema
            || provenance.core_wasm_contract != declared_contract(&manifest.layers)
            || provenance.application_kappa != application_kappa
            || provenance.guest_content_kappa != guest_kappa
            || provenance.model_content_kappa != model_kappa
            || !guest.starts_with(b"\0asm")
            || !view.starts_with(b"HOLOVIEW\0\x01")
            || content_id(model) != provenance.model_id
            || digest_fields
                .into_iter()
                .any(|digest| !digest_is_valid(digest))
            || !revision_is_valid(&provenance.lexlean_commit)
            || !revision_is_valid(&provenance.lean4_prod_commit)
            || !revision_is_valid(&provenance.hologram_live_commit)
            || !revision_is_valid(&provenance.uor_hologram_commit)
            || provenance.cargo_name.is_empty()
            || provenance.cargo_version.is_empty()
            || encode_json(&provenance)? != objects[2]
        {
            return Err(PrismError::new(
                "PP3015",
                "Prism provenance is missing or disagrees with archive content",
            ));
        }
    }
    let mut blobs = BTreeMap::new();
    for (kappa, bytes) in [
        (capability_kappa.clone(), capabilities),
        (guest_kappa.clone(), guest),
        (view_kappa.clone(), view),
        (model_kappa.clone(), model),
    ] {
        if blobs.insert(kappa, bytes.to_vec()).is_some() {
            return Err(PrismError::new(
                "PP3008",
                "two content objects of the holo have the same κ",
            ));
        }
    }
    // The optional objects: each a blob a statement may name, and each held to its own rule.
    for (i, role) in optional.iter().enumerate() {
        let object = objects[ROLES_V5.len() + i];
        let problem = match *role {
            "snapshot" => snapshot_problem(objects[1], object).map(|p| ("PP3014", p)),
            _ => sources_problem(object).map(|p| ("PP3008", p)),
        };
        if let Some((code, problem)) = problem {
            return Err(PrismError::new(code, problem));
        }
        if blobs
            .insert(content_kappa(object), object.to_vec())
            .is_some()
        {
            return Err(PrismError::new(
                "PP3008",
                "two content objects of the holo have the same κ",
            ));
        }
    }
    if let Some(payload) = objects.get(base) {
        attestation::decode_section(payload, &blobs)?;
    }
    let identities = HoloIdentities {
        guest_content_kappa: guest_kappa,
        view_content_kappa: view_kappa,
        model_content_kappa: model_kappa,
        application_kappa,
        archive_fingerprint: seal_hex(bytes),
        archive_kappa: content_kappa(bytes),
    };
    Ok(ParsedApplicationArchive {
        application_manifest: manifest_bytes.to_vec(),
        metadata: objects[1].to_vec(),
        prism_extension: objects[2].to_vec(),
        blobs,
        identities,
        capability_kappa,
    })
}

/// Re-emit a legacy physical-v4 application holo as a holo v5 (ADR-017).
///
/// The guest, view, model, capability set and source manifest keep their
/// bytes; the manifest and provenance are derived again with κ-labels, and the
/// result is sealed as a UORC archive. Attestations are not carried over:
/// their subjects name BLAKE3 labels, so the holo is signed again. A v5 holo
/// is returned unchanged.
pub fn upgrade_application(bytes: &[u8]) -> Result<Vec<u8>, PrismError> {
    if v5::is_uorc(bytes) {
        validate_application(bytes)?;
        return Ok(bytes.to_vec());
    }
    let parsed = parse_application_v4(bytes)?;
    let provenance: ModelProvenanceV1 = serde_json::from_slice(&parsed.prism_extension)
        .map_err(|error| PrismError::new("PP3015", format!("model provenance: {error}")))?;
    let blob =
        |label: &str| {
            parsed.blobs.get(label).cloned().ok_or_else(|| {
                PrismError::new("PP3008", format!("{label} is not a blob of the holo"))
            })
        };
    let identities = &parsed.identities;
    let model_document = blob(&identities.model_content_kappa)?;
    let (view_model_id, browser_projection_sha256) = match &provenance.view_binding {
        ViewBinding::Present {
            view_model_id,
            browser_projection: BrowserProjection::Present { sha256 },
            ..
        } => (view_model_id.clone(), sha256.clone()),
        _ => {
            return Err(PrismError::new(
                "PP3015",
                "portable View applications require a bound browser projection",
            ))
        }
    };
    let application_name = serde_json::from_slice::<serde_json::Value>(&model_document)
        .ok()
        .and_then(|document| document["application"]["name"].as_str().map(str::to_owned))
        .unwrap_or_else(|| provenance.cargo_name.clone());
    let input = ApplicationArchiveInput {
        application_name,
        guest_wasm: blob(&identities.guest_content_kappa)?,
        view_bundle: blob(&identities.view_content_kappa)?,
        model_document,
        source_manifest: parsed.metadata.clone(),
        provenance: ArchiveProvenance {
            source_id: provenance.source_id,
            semantic_id: provenance.semantic_id,
            compiler_semantics_id: provenance.compiler_semantics_id,
            snapshot_id: provenance.snapshot_id,
            stdlib_semantics_id: provenance.stdlib_semantics_id,
            prism_stdlib_crate_sha256: provenance.prism_stdlib_crate_sha256,
            lexlean_commit: provenance.lexlean_commit,
            lexlean_package_sha256: provenance.lexlean_package_sha256,
            lean4_prod_commit: provenance.lean4_prod_commit,
            hologram_live_commit: provenance.hologram_live_commit,
            uor_hologram_commit: provenance.uor_hologram_commit,
            target_profile_id: provenance.target_profile_id,
            lean_manifest_sha256: provenance.lean_manifest_sha256,
            lcnf_manifest_sha256: provenance.lcnf_manifest_sha256,
            generated_core_sha256: provenance.generated_core_sha256,
            cargo_name: provenance.cargo_name,
            cargo_version: provenance.cargo_version,
            cargo_crate_sha256: provenance.cargo_crate_sha256,
            view_model_id,
            browser_projection_sha256,
        },
        basis: None,
    };
    let holo = compose_application(&input)?;
    if !parsed
        .blobs
        .contains_key(&v4_label(&holo.capability_request))
    {
        return Err(PrismError::new(
            "PP3008",
            "the v4 holo requests capabilities this writer does not compose",
        ));
    }
    Ok(holo.bytes)
}

/// The unsigned objects of a holo v5 and its attestation payload, if any.
type SplitV5 = (Vec<Vec<u8>>, Option<Vec<u8>>);

/// Re-emit a verified, unsigned holo v5 as a holo v6 (ADR-018), byte for byte
/// as prism-code's `upgradeToV6` does. The source manifest and the four content
/// objects keep their bytes. The manifest and the provenance are v5's with every
/// κ relabelled `blake3:` over the same bytes, under `prism/holo/6` and
/// `prismpm/model-provenance/3`, and the provenance names the new manifest. The
/// build's `*_sha256` fields and LexLean's ids are kept (ADR-018 §7), and so is a
/// `basis`, the SDK image's OCI digest (ADR-018 §3). A signed holo is refused:
/// its statements name v5 subjects. A v6 is returned unchanged.
pub fn upgrade_application_v6(bytes: &[u8]) -> Result<Vec<u8>, PrismError> {
    match v5::format_of(bytes) {
        Some(v5::Format::V6) => {
            validate_application(bytes)?;
            return Ok(bytes.to_vec());
        }
        Some(v5::Format::V5) => {}
        None => {
            return Err(PrismError::new(
                "PP3001",
                "only a holo v5 is upgraded to v6; rebuild a v4 holo as a v5 first",
            ))
        }
    }
    parse_application_v5(bytes)?;
    let objects = v5::read_objects(bytes, v5::APPLICATION_BUDGET)?;
    if objects.len() != ROLES_V5.len() {
        return Err(PrismError::new(
            "PP3016",
            "a signed holo v5 is not upgraded: its statements name v5 subjects; strip them, upgrade, and sign the holo v6",
        ));
    }
    let relabel = |bytes: &[u8]| v5::label(v5::Format::V6, bytes);
    let mut manifest: ManifestV5 = serde_json::from_slice(objects[0])
        .map_err(|error| PrismError::new("PP3012", format!("holo manifest: {error}")))?;
    // The basis names the SDK image by its OCI digest, not bytes of the holo: it is kept as it is.
    manifest.schema = MANIFEST_SCHEMA_V6.to_owned();
    manifest.requires = relabel(objects[3]);
    for (layer, index) in manifest.layers.iter_mut().zip([4, 5]) {
        layer.kappa = relabel(objects[index]);
    }
    for (row, index) in manifest.objects.iter_mut().zip([1, 3, 4, 5, 6]) {
        row.kappa = relabel(objects[index]);
    }
    let manifest_bytes = encode_json(&manifest)?;
    let mut provenance: ModelProvenanceV1 = serde_json::from_slice(objects[2])
        .map_err(|error| PrismError::new("PP3015", format!("model provenance: {error}")))?;
    provenance.schema = PROVENANCE_SCHEMA_V6.to_owned();
    provenance.guest_content_kappa = relabel(objects[4]);
    provenance.model_content_kappa = relabel(objects[6]);
    if let ViewBinding::Present {
        view_content_kappa, ..
    } = &mut provenance.view_binding
    {
        *view_content_kappa = relabel(objects[5]);
    }
    provenance.application_kappa = relabel(&manifest_bytes);
    let provenance_bytes = encode_json(&provenance)?;
    let upgraded = v5::write_objects_as(
        v5::Format::V6,
        &[
            manifest_bytes.as_slice(),
            objects[1],
            &provenance_bytes,
            objects[3],
            objects[4],
            objects[5],
            objects[6],
        ],
    );
    validate_application(&upgraded)?;
    Ok(upgraded)
}

/// A canonical v4 holo's JSON manifest, the `prism/holo/6` object byte for byte
/// (ADR-019, decided for step 2).
pub const HOLO_MANIFEST_EXTENSION: &str = "https://uor.foundation/extension/prism-holo-manifest/v1";
const ATTESTATION_EXTENSION: &str = "https://uor.foundation/extension/attestation-bundle/v1";

/// The wire kind codes of a canonical v4 application holo (`Foundation.Holo.V1.Format`).
const KIND_METADATA: u8 = 8;
const KIND_EXTENSION: u8 = 14;
const KIND_APP_MANIFEST: u8 = 15;
const KIND_CONTENT_BLOB: u8 = 16;

/// A canonical v4 holo's sections, as `(wire kind, body)` in archive order.
type CanonicalSections = Vec<(u8, Vec<u8>)>;

/// The sections of a canonical v4 holo that embeds its JSON manifest, as
/// `(wire kind, body)` in archive order, or `None` for any other holo: a
/// legacy v4 holo, which keeps its closed reader, or bytes no canonical frame
/// admits. The frame (`Foundation.Holo.V1.Wire.validCanonicalArchiveFrame`)
/// and the BLAKE3 footer are checked before any section is returned.
fn canonical_v4_sections(bytes: &[u8]) -> Result<Option<CanonicalSections>, PrismError> {
    if !bytes.starts_with(b"HOLO") || !modeled(wire::validCanonicalArchiveFrame(bytes))? {
        return Ok(None);
    }
    let mut sections = Vec::new();
    for index in 0.. {
        let Some(kind) = modeled(wire::canonicalArchiveSectionKind(bytes.to_vec(), index))? else {
            break;
        };
        let body = required(
            modeled(wire::canonicalArchiveSection(bytes.to_vec(), index))?,
            "PP3003",
            "canonical archive omits a section its table names",
        )?;
        sections.push((kind.first().copied().unwrap_or(0), body));
    }
    let embeds = sections.iter().any(|(kind, body)| {
        *kind == KIND_EXTENSION && extension_key(body) == Some(HOLO_MANIFEST_EXTENSION.as_bytes())
    });
    if !embeds {
        return Ok(None);
    }
    let footer = bytes.len() - 32;
    if blake3::hash(&bytes[..footer]).as_bytes().as_slice() != &bytes[footer..] {
        return Err(PrismError::new(
            "PP3004",
            "archive footer does not match its body",
        ));
    }
    Ok(Some(sections))
}

/// The key of an extension section body (`u16` length, then the key).
fn extension_key(body: &[u8]) -> Option<&[u8]> {
    let length = usize::from(u16::from_le_bytes([*body.first()?, *body.get(1)?]));
    body.get(2..2 + length)
}

fn extension_body(key: &str, payload: &[u8]) -> Result<Vec<u8>, PrismError> {
    let length = u16::try_from(key.len())
        .map_err(|_| PrismError::new("PP3013", "an extension key is longer than 65535 bytes"))?;
    let mut body = length.to_le_bytes().to_vec();
    body.extend_from_slice(key.as_bytes());
    body.extend_from_slice(payload);
    Ok(body)
}

/// The attestation payload of a canonical v4 holo's sections, if it carries one.
fn canonical_attestation_payload(sections: &CanonicalSections) -> Option<Vec<u8>> {
    sections.iter().find_map(|(kind, body)| {
        let key = extension_key(body)?;
        (*kind == KIND_EXTENSION && key == ATTESTATION_EXTENSION.as_bytes())
            .then(|| body[2 + key.len()..].to_vec())
    })
}

/// The canonical v4 holo of `sections` with its attestation section replaced
/// by `payload`, or removed when `payload` is `None`. The generated canonical
/// encoder puts every row in ADR-016 §2.5 order.
fn canonical_v4_with_attestations(
    sections: CanonicalSections,
    payload: Option<Vec<u8>>,
) -> Result<Vec<u8>, PrismError> {
    let mut rows = Vec::with_capacity(sections.len() + 1);
    for (kind, body) in sections {
        let attestation = kind == KIND_EXTENSION
            && extension_key(&body) == Some(ATTESTATION_EXTENSION.as_bytes());
        if !attestation {
            rows.push(wire::CanonicalSection {
                kind: wire_kind(kind)?,
                payload: body,
            });
        }
    }
    if let Some(payload) = payload {
        rows.push(wire::CanonicalSection {
            kind: wire::SectionKind::Extension,
            payload: extension_body(ATTESTATION_EXTENSION, &payload)?,
        });
    }
    frame_canonical_v4(&rows)
}

/// The generated section kind of a canonical v4 application row's wire code.
fn wire_kind(kind: u8) -> Result<wire::SectionKind, PrismError> {
    match kind {
        KIND_APP_MANIFEST => Ok(wire::SectionKind::AppManifest),
        KIND_METADATA => Ok(wire::SectionKind::Metadata),
        KIND_EXTENSION => Ok(wire::SectionKind::Extension),
        KIND_CONTENT_BLOB => Ok(wire::SectionKind::ContentBlob),
        _ => Err(PrismError::new(
            "PP3003",
            "a canonical v4 application holo holds a section of another kind",
        )),
    }
}

/// Frame `rows` as a canonical v4 holo: the generated encoder orders and
/// checks them, then the BLAKE3 footer seals the body.
fn frame_canonical_v4(rows: &[wire::CanonicalSection]) -> Result<Vec<u8>, PrismError> {
    let body = required(
        modeled(wire::canonicalArchiveBody(rows))?,
        "PP3003",
        "the canonical encoder refused the application's sections",
    )?;
    let footer = blake3::hash(&body).as_bytes().to_vec();
    required(
        modeled(wire::canonicalFrameArchive(body, footer))?,
        "PP3003",
        "the canonical encoder refused the application's frame",
    )
}

/// The application directory a canonical v4 holo carries: the legacy v4
/// directory, field for field, naming the manifest's layers and every blob.
fn canonical_directory(
    manifest: &ManifestV5,
    blobs: &BTreeMap<String, Vec<u8>>,
) -> Result<Vec<u8>, PrismError> {
    let (wasm, view) = match manifest.layers.as_slice() {
        [wasm, view] => (wasm, view),
        _ => {
            return Err(PrismError::new(
                "PP3011",
                "the manifest does not hold one wasm layer then one view layer, the AppManifest layer shape",
            ))
        }
    };
    let directory = Directory {
        schema_version: 1,
        primary_layer: Some(0),
        requires_kappa: manifest.requires.clone(),
        layers: vec![
            DirectoryLayer {
                position: 0,
                kind: "wasm".to_owned(),
                content_kappa: wasm.kappa.clone(),
                entry: wasm.entry.clone(),
                contract: wasm.contract.clone(),
                architecture: None,
                surface: None,
                engine: None,
            },
            DirectoryLayer {
                position: 1,
                kind: "view".to_owned(),
                content_kappa: view.kappa.clone(),
                entry: view.entry.clone(),
                contract: None,
                architecture: None,
                surface: view.surface.clone(),
                engine: None,
            },
        ],
        children: Vec::new(),
        blobs: blobs
            .iter()
            .map(|(kappa, content)| DirectoryBlob {
                kappa: kappa.clone(),
                byte_length: content.len() as u64,
            })
            .collect(),
    };
    serde_json::to_vec(&directory).map_err(|error| PrismError::new("PP9001", error.to_string()))
}

/// `provenance` with its `application_kappa` set to `kappa`, canonically encoded.
fn provenance_naming(provenance: &[u8], kappa: &str) -> Result<Vec<u8>, PrismError> {
    let mut value: serde_json::Value = serde_json::from_slice(provenance)
        .map_err(|error| PrismError::new("PP3015", format!("model provenance: {error}")))?;
    let object = value
        .as_object_mut()
        .ok_or_else(|| PrismError::new("PP3015", "model provenance is not a JSON object"))?;
    object.insert(
        "application_kappa".to_owned(),
        serde_json::Value::String(kappa.to_owned()),
    );
    encode_value(&value)
}

/// Re-emit a verified, unsigned holo v5 or v6 as canonical v4 (ADR-019 §3,
/// §4). Every content object keeps its bytes, so the application κ, the κ of
/// its AppManifest, is unchanged. The rows, in ADR-016 §2.5 order: the
/// AppManifest; the source manifest as metadata; the application directory,
/// the JSON manifest byte for byte and the provenance naming the AppManifest,
/// as extensions in key order; then every content object, snapshot and sources
/// included, as a blob in κ order. A session-world guest has no AppManifest
/// form yet and stays v6, and a signed holo is refused: its statements name the
/// old container. `prism-code`'s `upgradeToV4` writes the same bytes.
pub fn upgrade_application_v4(bytes: &[u8]) -> Result<Vec<u8>, PrismError> {
    let v6 = match v5::format_of(bytes) {
        Some(v5::Format::V6) => bytes.to_vec(),
        Some(v5::Format::V5) => upgrade_application_v6(bytes)?,
        None => {
            return Err(PrismError::new(
                "PP3001",
                "only a holo v5 or v6 is upgraded to canonical v4; this one is already v4",
            ))
        }
    };
    let parsed = parse_application_v5(&v6)?;
    let objects = v5::read_objects(&v6, v5::APPLICATION_BUDGET)?;
    if objects.len() != ROLES_V5.len() + optional_roles(v5::Format::V6, objects[0]).len() {
        return Err(PrismError::new(
            "PP3016",
            "a signed holo is not upgraded: its statements name the v6 container; strip them, upgrade, and sign the canonical v4 holo",
        ));
    }
    let app_manifest = application_manifest(&v6)?;
    let manifest: ManifestV5 = serde_json::from_slice(objects[0])
        .map_err(|error| PrismError::new("PP3012", format!("holo manifest: {error}")))?;
    let provenance = provenance_naming(objects[2], &v4_label(&app_manifest))?;
    let section = |kind, payload| wire::CanonicalSection { kind, payload };
    let mut sections = vec![
        section(wire::SectionKind::AppManifest, app_manifest),
        section(wire::SectionKind::Metadata, objects[1].to_vec()),
        section(
            wire::SectionKind::Extension,
            extension_body(
                DIRECTORY_EXTENSION,
                &canonical_directory(&manifest, &parsed.blobs)?,
            )?,
        ),
        section(
            wire::SectionKind::Extension,
            extension_body(HOLO_MANIFEST_EXTENSION, objects[0])?,
        ),
        section(
            wire::SectionKind::Extension,
            extension_body(PRISM_EXTENSION, &provenance)?,
        ),
    ];
    for (label, content) in &parsed.blobs {
        let mut payload = label.as_bytes().to_vec();
        payload.extend_from_slice(content);
        sections.push(section(wire::SectionKind::ContentBlob, payload));
    }
    let archive = frame_canonical_v4(&sections)?;
    parse_application(&archive)?;
    Ok(archive)
}

/// Read a canonical v4 holo (ADR-019): rebuild the holo v6 its embedded
/// manifest describes and hold it to every v6 rule, then hold the v4 rows to
/// it: blob labels are their contents' κ, the AppManifest section is the one
/// derived from the manifest, the provenance names that AppManifest, the
/// directory is the one the manifest and blobs give, and no blob is unnamed.
fn parse_application_canonical_v4(
    bytes: &[u8],
    sections: CanonicalSections,
) -> Result<ParsedApplicationArchive, PrismError> {
    let mut app_manifest = None;
    let mut metadata = None;
    let mut extensions = BTreeMap::new();
    let mut blobs = BTreeMap::new();
    for (kind, body) in sections {
        match kind {
            KIND_APP_MANIFEST => app_manifest = Some(body),
            KIND_METADATA => metadata = Some(body),
            KIND_EXTENSION => {
                let key = extension_key(&body)
                    .ok_or_else(|| PrismError::new("PP3013", "an extension has no key"))?
                    .to_vec();
                let payload = body[2 + key.len()..].to_vec();
                extensions.insert(key, payload);
            }
            KIND_CONTENT_BLOB if body.len() >= 71 => {
                let (label, content) = body.split_at(71);
                let label = String::from_utf8(label.to_vec())
                    .map_err(|_| PrismError::new("PP3008", "a content blob label is not UTF-8"))?;
                if label != v4_label(content) {
                    return Err(PrismError::new(
                        "PP3008",
                        format!("content blob {label} is not the κ of its bytes"),
                    ));
                }
                blobs.insert(label, content.to_vec());
            }
            _ => {
                return Err(PrismError::new(
                    "PP3003",
                    "a canonical v4 application holo holds a section of another kind",
                ))
            }
        }
    }
    let missing =
        |what: &str| PrismError::new("PP3003", format!("the canonical v4 holo has no {what}"));
    let app_manifest = app_manifest.ok_or_else(|| missing("AppManifest"))?;
    let metadata = metadata.ok_or_else(|| missing("source manifest"))?;
    let extension = |key: &str| {
        extensions
            .get(key.as_bytes())
            .cloned()
            .ok_or_else(|| missing(key))
    };
    let directory = extension(DIRECTORY_EXTENSION)?;
    let manifest_bytes = extension(HOLO_MANIFEST_EXTENSION)?;
    let provenance = extension(PRISM_EXTENSION)?;
    let allowed = [
        DIRECTORY_EXTENSION,
        HOLO_MANIFEST_EXTENSION,
        PRISM_EXTENSION,
        ATTESTATION_EXTENSION,
    ];
    if extensions
        .keys()
        .any(|key| !allowed.iter().any(|name| name.as_bytes() == key.as_slice()))
    {
        return Err(PrismError::new(
            "PP3013",
            "the canonical v4 holo carries an unknown extension",
        ));
    }
    let manifest: ManifestV5 = serde_json::from_slice(&manifest_bytes)
        .map_err(|error| PrismError::new("PP3012", format!("holo manifest: {error}")))?;
    let object = |role: &str| -> Result<&Vec<u8>, PrismError> {
        let row = manifest
            .objects
            .iter()
            .find(|row| row.role == role)
            .ok_or_else(|| {
                PrismError::new("PP3012", format!("the embedded manifest lists no {role}"))
            })?;
        blobs.get(&row.kappa).ok_or_else(|| {
            PrismError::new(
                "PP3012",
                format!(
                    "the embedded manifest's {role} {} is not a blob of the holo",
                    row.kappa
                ),
            )
        })
    };
    let optional = optional_roles(v5::Format::V6, &manifest_bytes);
    let mut v6_objects: Vec<Vec<u8>> = vec![
        manifest_bytes.clone(),
        metadata.clone(),
        provenance_naming(&provenance, &v5::label(v5::Format::V6, &manifest_bytes))?,
    ];
    for role in ROLES_V5[CONTENT_OBJECTS].iter().chain(optional.iter()) {
        v6_objects.push(object(role)?.clone());
    }
    if v6_objects.len() - 3 != blobs.len() {
        return Err(PrismError::new(
            "PP3012",
            "the canonical v4 holo holds a blob its embedded manifest does not name",
        ));
    }
    if let Some(attestations) = extensions.get(ATTESTATION_EXTENSION.as_bytes()) {
        v6_objects.push(attestations.clone());
    }
    let v6 = parse_application_v5(&v5::write_objects_as(v5::Format::V6, &v6_objects))?;
    let derived = app_manifest_of(
        &manifest.layers,
        object("capabilities")?,
        object("guest")?,
        object("view")?,
    )?;
    if derived != app_manifest {
        return Err(PrismError::new(
            "PP3011",
            "the AppManifest derived from the embedded manifest is not the AppManifest section",
        ));
    }
    let application_kappa = v4_label(&app_manifest);
    if provenance != provenance_naming(&provenance, &application_kappa)? {
        return Err(PrismError::new(
            "PP3015",
            "the provenance does not name the AppManifest's κ, or is not canonical",
        ));
    }
    if directory != canonical_directory(&manifest, &blobs)? {
        return Err(PrismError::new(
            "PP3012",
            "the application directory is not the one the embedded manifest and blobs give",
        ));
    }
    Ok(ParsedApplicationArchive {
        application_manifest: app_manifest,
        metadata,
        prism_extension: provenance,
        blobs,
        identities: HoloIdentities {
            application_kappa,
            archive_fingerprint: seal_hex(bytes),
            archive_kappa: v4_label(bytes),
            ..v6.identities
        },
        capability_kappa: v6.capability_kappa,
    })
}

/// The unsigned objects of a validated v5 holo and its attestation payload.
fn split_v5(bytes: &[u8]) -> Result<SplitV5, PrismError> {
    parse_application_v5(bytes)?;
    let mut objects: Vec<Vec<u8>> = v5::read_objects(bytes, v5::APPLICATION_BUDGET)?
        .into_iter()
        .map(<[u8]>::to_vec)
        .collect();
    let format = v5::format_of(bytes).unwrap_or(v5::Format::V5);
    let base = ROLES_V5.len() + optional_roles(format, &objects[0]).len();
    let attestations = (objects.len() > base).then(|| objects.remove(base));
    Ok((objects, attestations))
}

#[cfg(test)]
#[path = "archive_tests.rs"]
mod tests;
