import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { LineChart } from '@/features/monitoring/LineChart';
import '@testing-library/jest-dom';

describe('LineChart', () => {
  const data = [10, 20, 30, 40, 50];

  it('renders correctly with default props', () => {
    render(<LineChart data={data} color="blue" label="CPU Usage" />);
    expect(screen.getByText('CPU Usage')).toBeInTheDocument();
    expect(screen.getByText('50%')).toBeInTheDocument();
  });

  it('renders formatted values if valueFormatter is provided', () => {
    const formatter = (v: number) => `${v}m`;
    render(
      <LineChart
        data={data}
        color="blue"
        label="CPU Usage"
        valueFormatter={formatter}
        limitValue={100}
      />
    );
    expect(screen.getByText('50m / 100m')).toBeInTheDocument();
  });

  it('handles empty data', () => {
    render(<LineChart data={[]} color="blue" label="CPU Usage" />);
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('slices longer series to the 30 most recent points', () => {
    const manyPoints = Array.from({ length: 35 }, (_, index) => index + 1);
    const { container } = render(<LineChart data={manyPoints} color="blue" label="CPU Usage" />);

    expect(container.querySelector('polyline')?.getAttribute('points')?.split(' ')).toHaveLength(30);
  });

  it('handles isPercent=false with limitValue', () => {
    render(
      <LineChart
        data={[500]}
        color="purple"
        label="Memory"
        isPercent={false}
        limitValue={1000}
      />
    );
    // last data point is 500, which is 50% of 1000.
    // However, the text display shows Math.round(data.at(-1))% regardless of isPercent for the label on the right
    expect(screen.getByText('500%')).toBeInTheDocument();
  });

  it('applies correct stroke color based on color prop', () => {
    const { container } = render(<LineChart data={data} color="blue" label="CPU" />);
    const polyline = container.querySelector('polyline');
    expect(polyline).toHaveAttribute('stroke', '#3b82f6');

    const { container: purpleContainer } = render(<LineChart data={data} color="purple" label="CPU" />);
    const purplePolyline = purpleContainer.querySelector('polyline');
    expect(purplePolyline).toHaveAttribute('stroke', '#a855f7');
  });

  it('turns the chart red while overloaded without hiding it', () => {
    const { container } = render(
      <LineChart data={data} color="blue" label="CPU" isAlert />
    );

    expect(screen.getByText('CPU')).toBeInTheDocument();
    expect(container.querySelector('polyline')).toHaveAttribute('stroke', '#ef4444');
    expect(container.querySelector('path')).toHaveAttribute('fill', 'rgba(239, 68, 68, 0.15)');
  });

  it('handles isPercent=false without limitValue and valueFormatter without limitValue', () => {
    const formatter = (v: number) => `${v} units`;
    const { container } = render(
      <LineChart
        data={[25]}
        color="emerald"
        label="Bandwidth"
        isPercent={false}
        valueFormatter={formatter}
      />
    );

    expect(screen.getByText('25 units / 0 units')).toBeInTheDocument();
    const path = container.querySelector('path');
    expect(path).toHaveAttribute('fill', 'rgba(168, 85, 247, 0.1)');
  });

  it('handles array with falsy/zero last element and valueFormatter with limitValue 0', () => {
    const formatter = (v: number) => `${v} B`;
    render(
      <LineChart
        data={[0]}
        color="blue"
        label="Traffic"
        valueFormatter={formatter}
        limitValue={0}
      />
    );
    expect(screen.getByText('0 B / 0 B')).toBeInTheDocument();
    expect(screen.getByText('0%')).toBeInTheDocument();
  });

  it('falls back to 0 for the current value when the latest data point is undefined', () => {
    const formatter = (v: number) => `${v} u`;
    render(
      <LineChart
        data={[25, undefined] as unknown as number[]}
        color="blue"
        label="Sparse"
        valueFormatter={formatter}
      />
    );

    // Neither currentValue nor data.at(-1) is defined, so both readouts use 0.
    expect(screen.getByText('0 u / 0 u')).toBeInTheDocument();
  });
});

describe('LineChart simulationSpeed transition classes', () => {
  it('applies transition-none when simulationSpeed is 10 and duration-[30ms] when simulationSpeed is 5', () => {
    useFlowStore.setState({ simulationSpeed: 10 });
    const { container, rerender } = render(
      <LineChart data={[10, 20]} color="blue" label="CPU" />
    );
    expect(container.querySelector('.transition-none')).toBeTruthy();

    useFlowStore.setState({ simulationSpeed: 5 });
    rerender(<LineChart data={[10, 20]} color="blue" label="CPU" />);
    expect(container.querySelector('.duration-\\[30ms\\]')).toBeTruthy();
  });
});

describe('LineChart simulationSpeed fallback', () => {
  it('falls back to speed 1 when simulationSpeed is 0', () => {
    useFlowStore.setState({ simulationSpeed: 0 });
    const { container } = render(
      <LineChart data={[10, 20]} color="blue" label="CPU" />
    );
    expect(container.querySelector('.duration-\\[150ms\\]')).toBeTruthy();
  });
});
