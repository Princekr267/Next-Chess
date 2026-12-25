/** The last wave running up the sand above the footer. Static. */
export function SolsticeShoreline() {
  return (
    <svg
      aria-hidden="true"
      data-testid="solstice-shoreline"
      className="solstice-shoreline"
      viewBox="0 0 1200 56"
      preserveAspectRatio="none"
    >
      <path className="shore-sea" d="M0 16C110 4 210 6 330 15S560 27 690 14 940 3 1050 12 1160 18 1200 13V57H0Z" />
      <path className="shore-shallow" d="M0 27C140 17 250 21 370 29S610 38 740 25 960 16 1080 25 1170 29 1200 26V57H0Z" />
      <path className="shore-wet" d="M0 43C120 34 240 36 350 43S600 53 730 41 970 33 1090 41 1170 44 1200 42V57H0Z" />
      <path className="shore-foam" d="M0 38C120 29 240 31 350 38S600 48 730 36 970 28 1090 36 1170 39 1200 37V42C1170 45 1150 43 1090 41 970 32 850 35 730 42 600 53 480 51 350 43 240 35 120 33 0 43Z" />
      <path className="shore-sand" d="M0 50C130 43 250 44 360 50S610 57 740 48 980 42 1100 48 1170 50 1200 49V57H0Z" />
    </svg>
  );
}
