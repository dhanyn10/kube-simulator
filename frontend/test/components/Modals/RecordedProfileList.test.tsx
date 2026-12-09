import { describe, it, expect, vi } from 'vitest';
import '@testing-library/jest-dom/vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { Gauge } from 'lucide-react';
import { RecordedProfileList, ProfileDetailColumn } from '@/components/Modals/RecordedProfileList';
import type { OverviewItem } from '@/activities/modals/attachedResourceOverviewHelpers';

const makeRow = (overrides: Partial<OverviewItem> = {}): OverviewItem => ({
  id: 'prof-1',
  name: 'web-hpa',
  profileName: 'High Load',
  ownerNode: { id: 'dep-1', label: 'web-deploy', type: 'Deployment' },
  rawItem: { id: 'prof-1', name: 'web-hpa' },
  ...overrides,
});

const detailColumns: ProfileDetailColumn[] = [
  { key: 'target', label: 'Target', render: (row) => <span>{row.name}-target</span> },
];

describe('RecordedProfileList', () => {
  it('renders rows in dark mode with active badge and triggers action callbacks', () => {
    const onSearchChange = vi.fn();
    const onReuse = vi.fn();
    const onEdit = vi.fn();
    const onDuplicate = vi.fn();
    const onDelete = vi.fn();

    render(
      <RecordedProfileList
        colorMode="dark"
        rows={[
          makeRow(),
          makeRow({
            id: 'prof-2',
            name: 'api-hpa',
            profileName: '',
            ownerNode: { id: 'dep-2', label: 'api-deploy', type: 'StatefulSet' },
          }),
        ]}
        search=""
        onSearchChange={onSearchChange}
        activeProfileId="prof-1"
        accent="purple"
        icon={Gauge}
        emptyText="No profiles"
        detailColumns={detailColumns}
        onReuse={onReuse}
        onEdit={onEdit}
        onDuplicate={onDuplicate}
        onDelete={onDelete}
      />
    );

    expect(screen.getByText('web-hpa')).toBeInTheDocument();
    expect(screen.getByText('Active')).toBeInTheDocument();
    expect(screen.getByText('High Load')).toBeInTheDocument();
    expect(screen.getByText('—')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText(/Search by profile/i), { target: { value: 'web' } });
    expect(onSearchChange).toHaveBeenCalledWith('web');

    fireEvent.click(screen.getAllByTitle('Reuse this recorded profile')[0]);
    expect(onReuse).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByTitle('Edit this recorded profile')[0]);
    expect(onEdit).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByTitle('Duplicate profile')[0]);
    expect(onDuplicate).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getAllByTitle('Delete from recorded profiles')[0]);
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('renders light mode, fuchsia accent, filters by search, and shows empty state', () => {
    const { rerender } = render(
      <RecordedProfileList
        colorMode="light"
        rows={[makeRow()]}
        search="non-matching"
        onSearchChange={vi.fn()}
        accent="fuchsia"
        icon={Gauge}
        emptyText="No matching profiles"
        detailColumns={detailColumns}
        onReuse={vi.fn()}
        onEdit={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText('No matching profiles')).toBeInTheDocument();

    rerender(
      <RecordedProfileList
        colorMode="light"
        rows={[makeRow()]}
        search="web"
        onSearchChange={vi.fn()}
        activeProfileId="prof-1"
        accent="fuchsia"
        icon={Gauge}
        emptyText="No matching profiles"
        detailColumns={detailColumns}
        onReuse={vi.fn()}
        onEdit={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    expect(screen.getByText('web-hpa')).toBeInTheDocument();
  });

  it('resizes columns via separator drag and clamps to minimum width 60px', () => {
    const { container, rerender } = render(
      <RecordedProfileList
        colorMode="dark"
        rows={[makeRow()]}
        search=""
        onSearchChange={vi.fn()}
        accent="purple"
        icon={Gauge}
        emptyText="No profiles"
        detailColumns={detailColumns}
        onReuse={vi.fn()}
        onEdit={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    const separators = screen.getAllByRole('button', { name: /Resize .* column/i });
    expect(separators.length).toBeGreaterThanOrEqual(4);

    // Drag first separator (Profile) left by 200px -> clamps to 60px
    fireEvent.mouseDown(separators[0], { clientX: 300 });
    fireEvent.mouseMove(globalThis as unknown as Window, { clientX: 100 });
    fireEvent.mouseUp(globalThis as unknown as Window);

    const cols = container.querySelectorAll('colgroup col');
    expect((cols[0] as HTMLElement).style.width).toBe('60px');

    // Drag remaining separators (Canvas Location, Target Element, detailColumn)
    fireEvent.mouseDown(separators[1], { clientX: 200 });
    fireEvent.mouseMove(globalThis as unknown as Window, { clientX: 250 });
    fireEvent.mouseUp(globalThis as unknown as Window);
    expect((cols[1] as HTMLElement).style.width).toBe('200px');

    fireEvent.mouseDown(separators[2], { clientX: 200 });
    fireEvent.mouseMove(globalThis as unknown as Window, { clientX: 220 });
    fireEvent.mouseUp(globalThis as unknown as Window);

    fireEvent.mouseDown(separators[3], { clientX: 200 });
    fireEvent.mouseMove(globalThis as unknown as Window, { clientX: 230 });
    fireEvent.mouseUp(globalThis as unknown as Window);

    // Adding a new detailColumn dynamically initializes its width
    rerender(
      <RecordedProfileList
        colorMode="dark"
        rows={[makeRow()]}
        search=""
        onSearchChange={vi.fn()}
        accent="purple"
        icon={Gauge}
        emptyText="No profiles"
        detailColumns={[
          ...detailColumns,
          { key: 'extra', label: 'Extra', render: () => <span>extra-val</span> },
        ]}
        onReuse={vi.fn()}
        onEdit={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />
    );
    expect(screen.getByText('extra-val')).toBeInTheDocument();
  });

  it('seeds the shared column widths before any resize happens', () => {
    const { container } = render(
      <RecordedProfileList
        colorMode="dark"
        rows={[makeRow()]}
        search=""
        onSearchChange={vi.fn()}
        accent="purple"
        icon={Gauge}
        emptyText="No profiles"
        detailColumns={[]}
        onReuse={vi.fn()}
        onEdit={vi.fn()}
        onDuplicate={vi.fn()}
        onDelete={vi.fn()}
      />
    );

    const cols = container.querySelectorAll('colgroup col');
    expect((cols[0] as HTMLElement).style.width).toBe('160px');
    expect((cols[1] as HTMLElement).style.width).toBe('150px');
    expect((cols[2] as HTMLElement).style.width).toBe('160px');
  });
});
