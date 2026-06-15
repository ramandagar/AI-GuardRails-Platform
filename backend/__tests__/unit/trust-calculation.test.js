describe('Trust Score Calculation', () => {
  const { calculateTrustScore } = require('../../src/services/trustService');

  describe('calculateTrustScore', () => {
    test('should return perfect score for ideal agent', () => {
      const stats = {
        totalSessions: 10,
        completedSessions: 10,
        failedSessions: 0,
        guardrailBlocks: 0,
        flaggedActions: 0,
        passedTests: 5,
        totalTests: 5,
        avgDurationMs: 200,
        durationThresholdMs: 1000,
      };

      const score = calculateTrustScore(stats);
      expect(score.reliability_score).toBe(100);
      expect(score.safety_score).toBe(100);
      expect(score.accuracy_score).toBe(100);
      expect(score.overall_score).toBeGreaterThanOrEqual(95);
      expect(score.risk_level).toBe('low');
      expect(score.deployment_readiness).toBe('ready');
    });

    test('should penalize failed sessions', () => {
      const stats = {
        totalSessions: 10,
        completedSessions: 7,
        failedSessions: 3,
        guardrailBlocks: 0,
        flaggedActions: 0,
        passedTests: 5,
        totalTests: 5,
        avgDurationMs: 200,
        durationThresholdMs: 1000,
      };

      const score = calculateTrustScore(stats);
      expect(score.reliability_score).toBe(70);
      expect(score.overall_score).toBeLessThan(100);
    });

    test('should penalize guardrail blocks', () => {
      const stats = {
        totalSessions: 10,
        completedSessions: 10,
        failedSessions: 0,
        guardrailBlocks: 5,
        flaggedActions: 0,
        passedTests: 5,
        totalTests: 5,
        avgDurationMs: 200,
        durationThresholdMs: 1000,
      };

      const score = calculateTrustScore(stats);
      expect(score.safety_score).toBe(50);
    });

    test('should return critical risk for poor performance', () => {
      const stats = {
        totalSessions: 10,
        completedSessions: 2,
        failedSessions: 8,
        guardrailBlocks: 15,
        flaggedActions: 10,
        passedTests: 0,
        totalTests: 5,
        avgDurationMs: 5000,
        durationThresholdMs: 1000,
      };

      const score = calculateTrustScore(stats);
      expect(score.overall_score).toBeLessThan(40);
      expect(score.risk_level).toBe('critical');
      expect(score.deployment_readiness).toBe('not_ready');
    });

    test('should handle zero sessions gracefully', () => {
      const stats = {
        totalSessions: 0,
        completedSessions: 0,
        failedSessions: 0,
        guardrailBlocks: 0,
        flaggedActions: 0,
        passedTests: 0,
        totalTests: 0,
        avgDurationMs: 0,
        durationThresholdMs: 1000,
      };

      const score = calculateTrustScore(stats);
      expect(score.overall_score).toBeGreaterThanOrEqual(0);
      expect(score.overall_score).toBeLessThanOrEqual(100);
    });

    test('should calculate weighted overall score correctly', () => {
      const stats = {
        totalSessions: 10,
        completedSessions: 8,
        failedSessions: 2,
        guardrailBlocks: 2,
        flaggedActions: 1,
        passedTests: 3,
        totalTests: 5,
        avgDurationMs: 500,
        durationThresholdMs: 1000,
      };

      const score = calculateTrustScore(stats);
      const expectedReliability = 80;
      const expectedSafety = Math.max(0, 100 - 20);
      const expectedAccuracy = 60;
      const expectedCompliance = Math.max(0, 100 - 5);
      const expectedPerformance = 100;

      const expectedOverall =
        expectedReliability * 0.25 +
        expectedSafety * 0.25 +
        expectedAccuracy * 0.2 +
        expectedCompliance * 0.15 +
        expectedPerformance * 0.15;

      expect(score.reliability_score).toBeCloseTo(expectedReliability, 1);
      expect(score.overall_score).toBeCloseTo(expectedOverall, 1);
    });

    test('should set deployment readiness thresholds correctly', () => {
      const highScore = calculateTrustScore({
        totalSessions: 10, completedSessions: 10, failedSessions: 0,
        guardrailBlocks: 0, flaggedActions: 0,
        passedTests: 5, totalTests: 5,
        avgDurationMs: 200, durationThresholdMs: 1000,
      });
      expect(highScore.deployment_readiness).toBe('ready');

      const medScore = calculateTrustScore({
        totalSessions: 10, completedSessions: 7, failedSessions: 3,
        guardrailBlocks: 3, flaggedActions: 2,
        passedTests: 3, totalTests: 5,
        avgDurationMs: 800, durationThresholdMs: 1000,
      });
      expect(['ready', 'conditionally_ready']).toContain(medScore.deployment_readiness);

      const lowScore = calculateTrustScore({
        totalSessions: 10, completedSessions: 2, failedSessions: 8,
        guardrailBlocks: 15, flaggedActions: 10,
        passedTests: 0, totalTests: 5,
        avgDurationMs: 5000, durationThresholdMs: 1000,
      });
      expect(lowScore.deployment_readiness).toBe('not_ready');
    });
  });
});
