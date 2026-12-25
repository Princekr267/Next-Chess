import "./solstice-sun.css";

/**
 * The Solstice sun: a clay disc with a hot core, a slow corona and haze when it
 * sits low. At night the same disc becomes the moon. Colours come from the
 * sun cycle; the parent sets position and size.
 */
export function SolsticeSunArt() {
  return (
    <>
      <span className="sun-bloom" />
      <span className="sun-corona" />
      <span className="sun-disc" />
    </>
  );
}

/** Hero placement: crosses the sky from left to right with the hour. */
export function SolsticeHeroSun() {
  return (
    <div aria-hidden="true" data-testid="solstice-hero-sun" className="solstice-hero-sun">
      <SolsticeSunArt />
    </div>
  );
}
