/**
 * PSBT Builder Tests
 */

import { PsbtBuilder } from '../../src/core/psbt';

describe('PsbtBuilder', () => {
  let psbtBuilder: PsbtBuilder;

  beforeAll(() => {
    psbtBuilder = new PsbtBuilder();
  });

  describe('estimateFee', () => {
    it('should estimate transaction fee correctly', () => {
      const inputCount = 1;
      const outputCount = 1;
      const feeRatePerByte = BigInt(5);

      const estimatedFee = psbtBuilder.estimateFee(inputCount, outputCount, feeRatePerByte);

      // Rough calculation: (148 bytes per input) + (34 bytes per output) + 10 bytes
      // = 148 + 34 + 10 = 192 bytes * 5 sat/byte = 960 satoshis
      expect(estimatedFee).toBeGreaterThan(BigInt(900));
      expect(estimatedFee).toBeLessThan(BigInt(1000));
    });

    it('should estimate higher fee for more inputs/outputs', () => {
      const fee1 = psbtBuilder.estimateFee(1, 1, BigInt(5));
      const fee2 = psbtBuilder.estimateFee(2, 2, BigInt(5));

      expect(fee2).toBeGreaterThan(fee1);
    });
  });

  describe('validatePsbt', () => {
    it('should return false for invalid PSBT hex', () => {
      const invalidHex = '00112233445566';
      const isValid = psbtBuilder.validatePsbt(invalidHex);

      expect(isValid).toBe(false);
    });
  });
});
