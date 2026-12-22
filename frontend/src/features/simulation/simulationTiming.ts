/**
 * Calculates tick interval duration based on simulation speed.
 */
export const getSimulationIntervalDuration = (speed: number): number => {
  const safeSpeed = Math.max(1, speed);
  return Math.max(10, Math.round(150 / safeSpeed));
};
