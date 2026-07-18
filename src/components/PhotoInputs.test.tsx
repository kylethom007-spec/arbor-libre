import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { PhotoInputs } from './PhotoInputs';

describe('mobile photo controls', () => {
  it('keeps camera capture single and gallery selection multiple', () => {
    render(<PhotoInputs idPrefix="test" onFiles={vi.fn().mockResolvedValue(undefined)} />);

    const camera = screen.getByLabelText(/Take photo/);
    const gallery = screen.getByLabelText('Choose photos');
    expect(camera).toHaveAttribute('capture', 'environment');
    expect(camera).not.toHaveAttribute('multiple');
    expect(gallery).toHaveAttribute('multiple');
    expect(gallery).not.toHaveAttribute('capture');
  });
});
