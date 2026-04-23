/**
 * Pure function: returns the slot index (0..n-1) aligned with the
 * right-side pointer (angle 0) for a given cumulative rotation angle.
 * @param {number} angle - cumulative rotation in radians
 * @param {number} n     - number of slots
 * @returns {number} integer index in [0, n-1]
 */
export function computeWinnerIndex(angle, n)
{
    const normalized = ((angle % (2 * Math.PI)) + 2 * Math.PI) % (2 * Math.PI);
    const slotAngle = (2 * Math.PI) / n;
    return Math.floor((2 * Math.PI - normalized) / slotAngle) % n;
}

/**
 * The canonical list of slot names used by the wheel.
 * Exported so tests can reference the same source of truth.
 */
export const NAMES = [
    "Forest", "Ocean", "River", "Meadow", "Terra", "Breeze", "Coral", "Willow"
];

/**
 * Pure function: returns the winner's display name for a given slot index.
 * This mirrors the assignment `result.textContent = NAMES[winnerIndex]` in spin().
 * @param {number} winnerIndex - integer in [0, NAMES.length - 1]
 * @returns {string} the name that will be shown in #result
 */
export function resolveWinnerName(winnerIndex)
{
    return NAMES[winnerIndex];
}

/**
 * Draws the wheel onto the provided CanvasRenderingContext2D at the given
 * cumulative rotation offset. Extracted as a pure, testable function that
 * accepts an explicit context so it can be exercised without a real DOM.
 *
 * @param {CanvasRenderingContext2D} ctx    - 2D rendering context to draw on
 * @param {number}                   width  - canvas width in pixels
 * @param {number}                   height - canvas height in pixels
 * @param {number}                   angle  - cumulative rotation offset in radians
 * @param {string[]}                 names  - slot labels (length determines N)
 * @param {string[]}                 colors - slot fill colors
 */
export function drawWheel(ctx, width, height, angle, names, colors)
{
    const N = names.length;
    const cx = width / 2;
    const cy = height / 2;
    const radius = Math.min(cx, cy) - 4;
    const sliceAngle = (2 * Math.PI) / N;

    ctx.clearRect(0, 0, width, height);

    for (let i = 0; i < N; i++)
    {
        const startAngle = angle + i * sliceAngle;
        const endAngle = startAngle + sliceAngle;

        ctx.beginPath();
        ctx.moveTo(cx, cy);
        ctx.arc(cx, cy, radius, startAngle, endAngle);
        ctx.closePath();
        ctx.fillStyle = colors[i % colors.length];
        ctx.fill();
        ctx.strokeStyle = "#1b3a1f";
        ctx.lineWidth = 2;
        ctx.stroke();

        const midAngle = startAngle + sliceAngle / 2;
        const textRadius = radius * 0.65;
        const tx = cx + textRadius * Math.cos(midAngle);
        const ty = cy + textRadius * Math.sin(midAngle);

        ctx.save();
        ctx.translate(tx, ty);
        ctx.rotate(midAngle + Math.PI / 2);
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 14px Georgia, serif";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(names[i], 0, 0);
        ctx.restore();
    }
}

/**
 * Creates an isolated spin controller for testing the concurrent-spin guard.
 * The controller exposes the same guard logic used in spin() without requiring
 * a DOM or a real animation loop.
 *
 * @returns {{ spin: () => boolean, isSpinning: () => boolean, reset: () => void }}
 */
export function createSpinController()
{
    let isSpinning = false;

    return {
        /**
         * Attempts to start a spin. Returns true if the spin was accepted
         * (i.e. no spin was already in progress), false if it was ignored.
         */
        spin()
        {
            if (isSpinning) return false; // guard: concurrent spin ignored
            isSpinning = true;
            return true;
        },
        /** Returns the current spinning state. */
        isSpinning() { return isSpinning; },
        /** Simulates animation completion — re-enables spinning. */
        reset() { isSpinning = false; }
    };
}
