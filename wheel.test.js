import { describe, it, expect, vi } from "vitest";
import * as fc from "fast-check";
import { computeWinnerIndex, createSpinController, resolveWinnerName, drawWheel, NAMES } from "./wheel.js";

const COLORS = [
    "#2d6a4f", "#1e6091", "#52b788", "#74c69d",
    "#a7c957", "#386641", "#6a994e", "#457b9d"
];

const N = 8; // number of slots (matches NAMES array in index.html)

describe("computeWinnerIndex", () =>
{
    /**
     * Property 1: Winner index is always in range
     * For any float angle, computeWinnerIndex(angle, N) must return
     * an integer in [0, N-1].
     * Validates: Requirements 4.3
     */
    it("Property 1: winner index is always in [0, N-1] for any float angle", () =>
    {
        fc.assert(
            fc.property(fc.float({ noNaN: true, noDefaultInfinity: true }), (angle) =>
            {
                const result = computeWinnerIndex(angle, N);
                return result >= 0 && result < N && Number.isInteger(result);
            }),
            { numRuns: 100 }
        );
    });

    // Unit tests for boundary cases — Requirements 3.3, 4.3

    it("angle = 0 returns slot 0", () =>
    {
        expect(computeWinnerIndex(0, N)).toBe(0);
    });

    it("angle = 2π returns slot 0 (equivalent to 0)", () =>
    {
        expect(computeWinnerIndex(2 * Math.PI, N)).toBe(0);
    });

    it("angle exactly on a slot boundary (one slot width) returns slot N-1", () =>
    {
        // At angle = 2π/N the wheel has rotated one slot forward.
        // normalized = 2π/N, so (2π - 2π/N) / (2π/N) = N-1 exactly → slot N-1.
        const slotAngle = (2 * Math.PI) / N;
        expect(computeWinnerIndex(slotAngle, N)).toBe(N - 1);
    });
});

/**
 * Property 3: Concurrent spin guard
 * For any number of rapid successive spin() calls, only the first call
 * is accepted (returns true) and isSpinning is true immediately after.
 * All subsequent calls while spinning is active must be ignored (return false).
 * Validates: Requirements 6.1
 */
describe("Concurrent spin guard", () =>
{
    it("Property 3: only the first spin() call is accepted; subsequent calls are ignored", () =>
    {
        fc.assert(
            fc.property(
                // Generate between 2 and 10 rapid successive spin attempts
                fc.integer({ min: 2, max: 10 }),
                (callCount) =>
                {
                    const controller = createSpinController();

                    const results = [];
                    for (let i = 0; i < callCount; i++)
                    {
                        results.push(controller.spin());
                    }

                    // First call must have been accepted
                    const firstAccepted = results[0] === true;
                    // All subsequent calls must have been ignored
                    const restIgnored = results.slice(1).every((r) => r === false);
                    // isSpinning must be true after the first call
                    const spinningFlagSet = controller.isSpinning() === true;

                    return firstAccepted && restIgnored && spinningFlagSet;
                }
            ),
            { numRuns: 100 }
        );
    });

    it("isSpinning is false before any spin and true immediately after the first spin", () =>
    {
        const controller = createSpinController();
        expect(controller.isSpinning()).toBe(false);
        controller.spin();
        expect(controller.isSpinning()).toBe(true);
    });

    it("spin() returns false on every call while already spinning", () =>
    {
        const controller = createSpinController();
        controller.spin(); // first call — accepted
        expect(controller.spin()).toBe(false);
        expect(controller.spin()).toBe(false);
    });
});

/**
 * Property 4: Winner display consistency
 * For any winnerIndex in [0, N-1], the name shown in #result must equal
 * NAMES[winnerIndex] — i.e. resolveWinnerName(winnerIndex) === NAMES[winnerIndex].
 * Validates: Requirements 5.1
 */
describe("Winner display consistency", () =>
{
    it("Property 4: result text equals NAMES[winnerIndex] for any valid index", () =>
    {
        fc.assert(
            fc.property(
                fc.integer({ min: 0, max: NAMES.length - 1 }),
                (winnerIndex) =>
                {
                    return resolveWinnerName(winnerIndex) === NAMES[winnerIndex];
                }
            ),
            { numRuns: 100 }
        );
    });
});

/**
 * Property 5: All slots rendered
 * For any rotation angle, drawWheel() must invoke ctx.arc() exactly N times —
 * one arc segment per slot.
 * Validates: Requirements 2.2, 2.3
 */
describe("All slots rendered", () =>
{
    /**
     * Builds a minimal mock of CanvasRenderingContext2D that counts arc() calls
     * and satisfies the other ctx method calls made by drawWheel.
     */
    function makeMockCtx()
    {
        let arcCallCount = 0;
        return {
            get arcCallCount() { return arcCallCount; },
            clearRect: () => { },
            beginPath: () => { },
            moveTo: () => { },
            arc: () => { arcCallCount++; },
            closePath: () => { },
            fill: () => { },
            stroke: () => { },
            save: () => { },
            translate: () => { },
            rotate: () => { },
            restore: () => { },
            fillText: () => { },
            fillStyle: "",
            strokeStyle: "",
            lineWidth: 0,
            font: "",
            textAlign: "",
            textBaseline: "",
        };
    }

    it("Property 5: arc() is called exactly N times for any rotation angle", () =>
    {
        const N = NAMES.length;
        fc.assert(
            fc.property(
                fc.float({ noNaN: true, noDefaultInfinity: true }),
                (angle) =>
                {
                    const mockCtx = makeMockCtx();
                    drawWheel(mockCtx, 400, 400, angle, NAMES, COLORS);
                    return mockCtx.arcCallCount === N;
                }
            ),
            { numRuns: 100 }
        );
    });
});
