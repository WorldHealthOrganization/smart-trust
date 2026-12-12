// The link colour of every PDF the content pipeline generates (main.tex,
// per-chapter and per-block documents), in one place.

/**
 * The colour of every link in a generated PDF: a quiet dark blue rather than
 * hyperref's pure `blue`. Owner, 2026-11-29: "bright blue should be toned
 * down for links". Links stay coloured (not boxed), so a reader still sees
 * them; the colour is close to the text so a page of cross-references does
 * not read as a page of blue. Needs xcolor, which the paper preamble loads.
 */
export const LINK_COLOUR_DEFINITION = "\\definecolor{foliolink}{HTML}{2B4C7E}";
export const LINK_COLOUR_KEYS = [
  "  colorlinks = true,",
  "  linkcolor  = foliolink,",
  "  citecolor  = foliolink,",
  "  urlcolor   = foliolink,",
];
