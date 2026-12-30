import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '@testing-library/jest-dom';
import { AttachedResourceOverviewFooter } from '@/features/modals/attachedResourceOverviewFooter';
import { getResourceOverviewMeta } from '@/features/workload/attachedResourceOverviewHelpers';

describe('AttachedResourceOverviewFooter', () => {
  it('renders and triggers the add action for VPA overviews', () => {
    const onAddVpa = vi.fn();

    render(
      <AttachedResourceOverviewFooter
        type="VPA"
        meta={getResourceOverviewMeta('VPA', 1)}
        filteredCount={1}
        allCount={1}
        colorMode="dark"
        onClose={vi.fn()}
        onAddConfigMap={vi.fn()}
        onAddSecret={vi.fn()}
        onAddHpa={vi.fn()}
        onAddVpa={onAddVpa}
        onAddResourceLimit={vi.fn()}
      />
    );

    const addButton = screen.getByTestId('overview-add-vpa-btn');
    expect(addButton).toHaveTextContent('+ Add VPA');

    fireEvent.click(addButton);
    expect(onAddVpa).toHaveBeenCalledTimes(1);
  });
});
