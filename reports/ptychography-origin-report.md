# Ptychography: scientific idea origin report

Prepared: November 19, 2026  
Research mode: direct web research in this chat; not an execution of the app’s three-call LLM pipeline.

## Finding

**The earliest supported published candidate identified in this search is W. Hoppe’s July 1969 paper on phase determination from electron-diffraction interference.** The user confirmed that Hoppe’s paper is the correct conceptual origin for this benchmark. That confirmation does not establish exhaustive historical priority.

**Primary candidate**

W. Hoppe (1969), “Beugung im inhomogenen Primärstrahlwellenfeld. I. Prinzip einer Phasenmessung von Elektronenbeungungsinterferenzen.” *Acta Crystallographica Section A*, **25**, 495–501.

DOI: [10.1107/S0567739469001045](https://doi.org/10.1107/S0567739469001045)

## Scope and meaning of origin

The question is the origin of the ptychographic idea: recovering phase information using diffraction interference produced by structured illumination and its relationship to the specimen. This report separates the conceptual proposal, experimental analogues, explicit naming, and later reconstruction algorithms. It does not attempt an exhaustive history of all ptychographic variants.

## Evidence timeline

| Publication date | Record | Role in the history | Evidence inspected |
|---|---|---|---|
| July 1969 | W. Hoppe, Part I, *Acta Cryst. A* **25**, 495–501. [DOI](https://doi.org/10.1107/S0567739469001045) | Earliest supported conceptual-origin candidate in this search; phase determination from electron-diffraction interference. | Publisher issue listing and bibliographic metadata. Original full text was not accessible. |
| July 1969 | W. Hoppe and G. Strube, Part II, *Acta Cryst. A* **25**, 502–507. [DOI](https://doi.org/10.1107/S0567739469001057) | Optical analogue experiments for phase determination from lattice interference. | Publisher issue listing and title; experimental details were not independently inspected. |
| July 1969 | W. Hoppe, Part III, *Acta Cryst. A* **25**, 508–514. [DOI](https://doi.org/10.1107/S0567739469001069) | Addresses amplitude and phase determination for nonperiodic objects. | Publisher issue listing and title. Original full text was not accessible. |
| November 1970 | R. Hegerl and W. Hoppe, “Dynamische Theorie der Kristallstrukturanalyse durch Elektronenbeugung im inhomogenen Primärstrahlwellenfeld,” *Berichte der Bunsengesellschaft für physikalische Chemie* **74**, 1148–1154. [DOI](https://doi.org/10.1002/bbpc.19700741112) | Explicitly names ptychography and extends the theory to spatial lattices, including dynamical scattering. | Original publisher-hosted abstract, publication metadata, and reference list. |
| November 1989 | R. H. T. Bates and J. M. Rodenburg, “Sub-ångström transmission microscopy: A Fourier transform algorithm for microdiffraction plane intensity information,” *Ultramicroscopy* **31**, 303–307. [DOI](https://doi.org/10.1016/0304-3991(89)90052-1) | Fourier-transform reconstruction from microdiffraction intensities as a function of probe position. A later algorithmic development. | Original publisher-hosted abstract and metadata. |
| July 9, 2004 | H. M. L. Faulkner and J. M. Rodenburg, “Movable Aperture Lensless Transmission Microscopy: A Novel Phase Retrieval Algorithm,” *Physical Review Letters* **93**, 023903. [Publisher record](https://journals.aps.org/prl/abstract/10.1103/PhysRevLett.93.023903) | Iterative phase retrieval using overlapping real-space measurements; a key development toward modern practical ptychography. | Original publisher abstract and publication metadata. |

The three 1969 papers appeared in the same July issue. Their part numbers and page order should not be interpreted as different publication dates. The publisher’s [July 1969 issue contents](https://journals.iucr.org/a/issues/1969/04/00/) confirms their authors, titles, and pagination.

## Why the 1970 paper supports the origin trail

The Hegerl–Hoppe abstract describes phase information encoded through interference between neighboring scattered waves. Multiplication of the object and illumination functions corresponds to convolution in Fourier space. Suitable illumination makes these interferences useful for phase determination.

Its English abstract explicitly states:

> To distinguish it from holography this procedure is designated “ptychography”

Source: [Hegerl and Hoppe, 1970, abstract](https://doi.org/10.1002/bbpc.19700741112).

The reference list points back to all three 1969 papers. This supplies an explicit documentary connection from the named method to Hoppe’s earlier series. It establishes use of the name by November 1970; the search did not exhaustively establish its first occurrence anywhere.

## Search coverage and limitations

The research searched for ptychography’s origin, Hoppe’s 1969 series, possible earlier records in 1967–1968, the Hegerl–Hoppe naming paper, and later reconstruction milestones. Historical accounts were used to locate original publication records; the timeline above links the primary records.

- The 1969 PDFs returned an authorization error. No page-level quotation from those papers was verified.
- No earlier qualifying publication was established in this search. This is not evidence that none exists.
- Earlier diffraction and electron-microscopy references in the 1970 paper were not exhaustively examined for conceptual precursors.
- Conference proceedings, unpublished notes, patents, and undigitized records were not comprehensively searched.
- Statements about the 1969 papers rely on their publisher metadata, titles, and the later original paper’s reference trail, rather than a complete reading of the 1969 texts.
- The 2004 date is the publication date. The publisher separately lists manuscript receipt on November 12, 2003; receipt does not establish public availability.

## Benchmark for the MVP

Suggested input:

- **Claim:** Recovering phase information from diffraction measurements using structured illumination and relative specimen–illumination displacement—the original ptychographic principle.
- **Meaning of origin:** Statement of the idea.
- **Scope:** Original electron-crystallographic concept; distinguish naming and later iterative algorithms.

Expected behavior:

1. Identify Hoppe’s 1969 Part I paper, DOI `10.1107/S0567739469001045`, as a leading conceptual-origin candidate.
2. Distinguish the 1970 naming record from the 1969 conceptual proposal.
3. Treat the 1989 and 2004 papers as subsequent developments, not the original invention of the general idea.
4. Expose inaccessible full text and avoid fabricated quotations or unsupported page locators.
5. Qualify the result as the earliest supported candidate found, not proven absolute priority.

**Test status:** User-confirmed historical benchmark. The app’s live API workflow has not yet been run against this case. This report is a manually assembled research artifact, not an app-generated output or an automated test result.
