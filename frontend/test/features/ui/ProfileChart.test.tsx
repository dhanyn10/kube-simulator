import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MiniCurvePreview } from '@/features/ui/MiniCurvePreview';
import { InteractiveTrafficChart } from '@/features/ui/InteractiveTrafficChart';
import { ResampleWarningOverlay } from '@/features/ui/ProfileChartControls';
import { InternetProfileItem } from '@/features/ui';
import { useFlowStore } from '@/store';
import { flushAnimationFrame } from '../../animationFrameHelpers';
import '@testing-library/jest-dom';

describe('ProfileChart', () => {
  const dummyProfile: InternetProfileItem = {
    id: 'p1',
    name: 'Standard E-Commerce Traffic',
    category: 'E-Commerce',
    description: 'Typical 24h traffic',
    hourly: {
      '00:00': 100,
      '01:00': 150,
      '12:00': 1000,
      '23:00': 200,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    Element.prototype.setPointerCapture = vi.fn();
    Element.prototype.releasePointerCapture = vi.fn();
    SVGElement.prototype.getBoundingClientRect = vi.fn().mockReturnValue({
      top: 10,
      left: 10,
      bottom: 290,
      right: 690,
      width: 680,
      height: 280,
      x: 10,
      y: 10,
      toJSON: () => {},
    });
    useFlowStore.setState({
      isSimulating: false,
    });
  });

  describe('MiniCurvePreview', () => {
    beforeEach(() => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
    });

    it('renders mini curve SVG preview in normal and applied/active dot state', async () => {
      const { container } = render(
        <MiniCurvePreview
          profile={dummyProfile}
          isApplied={true}
          currentMinuteIndex={720} // 12:00
          isRed={true}
        />
      );

      const svg = container.querySelector('svg');
      expect(svg).toBeInTheDocument();
      expect(screen.getByTestId('mini-active-traffic-dot')).toBeInTheDocument();

      // Trigger pointer move on overlay rect to test hover dot
      const overlayRect = screen.getByTestId('mini-chart-canvas-overlay');
      if (overlayRect) {
        await act(async () => {
          fireEvent.pointerMove(overlayRect, { clientX: 50, clientY: 20 });
          await flushAnimationFrame();
        });
        expect(screen.getByTestId('mini-hover-traffic-dot')).toBeInTheDocument();

        await act(async () => {
          fireEvent.pointerLeave(overlayRect);
        });
        expect(screen.queryByTestId('mini-hover-traffic-dot')).not.toBeInTheDocument();
      }
    });

    it('coalesces rapid pointer moves into a single animation frame update', async () => {
      const rafSpy = vi.spyOn(globalThis, 'requestAnimationFrame');
      render(
        <MiniCurvePreview
          profile={dummyProfile}
          isApplied={true}
          currentMinuteIndex={720}
          isRed={false}
        />
      );

      const overlayRect = screen.getByTestId('mini-chart-canvas-overlay');
      fireEvent.pointerMove(overlayRect, { clientX: 20, clientY: 20 });
      fireEvent.pointerMove(overlayRect, { clientX: 80, clientY: 20 });
      expect(rafSpy).toHaveBeenCalledTimes(1);

      await act(async () => {
        await flushAnimationFrame();
      });
      expect(screen.getByTestId('mini-hover-traffic-dot')).toBeInTheDocument();
      rafSpy.mockRestore();
    });

    it('handles currentHourIndex fallback when currentMinuteIndex is undefined', () => {
      render(
        <MiniCurvePreview
          profile={dummyProfile}
          isApplied={true}
          currentHourIndex={5}
          isRed={false}
        />
      );

      expect(screen.getByTestId('mini-active-traffic-dot')).toBeInTheDocument();
    });

    it('handles MiniCurvePreview without currentMinuteIndex or currentHourIndex (fallback minuteIdx 0)', () => {
      render(
        <MiniCurvePreview
          profile={dummyProfile}
          isApplied={true}
          isRed={false}
        />
      );

      expect(screen.getByTestId('mini-active-traffic-dot')).toBeInTheDocument();
    });

    it('renders mini curve preview with sub-hourly interval granularity', () => {
      const subHourlyProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '00:10': 120,
          '00:20': 140,
          '00:30': 150,
          '01:00': 200,
        }
      };

      const { container } = render(
        <MiniCurvePreview
          profile={subHourlyProfile}
          isApplied={true}
          currentMinuteIndex={10}
          isRed={false}
        />
      );

      const path = container.querySelector('path[stroke="#3b82f6"]');
      expect(path).toBeInTheDocument();
      expect(screen.getByTestId('mini-active-traffic-dot')).toBeInTheDocument();
    });
  });

  describe('InteractiveTrafficChart', () => {
    it('renders interval dropdown and horizontal zoom slider and auto-detects profile interval', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const subHourly10mProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '00:10': 120,
          '00:30': 150,
        }
      };

      const { rerender } = render(
        <InteractiveTrafficChart
          profile={subHourly10mProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const intervalSelect = screen.getByRole('combobox') as HTMLSelectElement;
      expect(intervalSelect).toBeInTheDocument();
      expect(intervalSelect.value).toBe('10');

      rerender(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );
      expect(intervalSelect.value).toBe('60');

      fireEvent.change(intervalSelect, { target: { value: '30' } });
      expect(intervalSelect.value).toBe('30');

      const zoomSlider = screen.getByRole('slider');
      expect(zoomSlider).toBeInTheDocument();
      fireEvent.change(zoomSlider, { target: { value: '200' } });
      expect(screen.getByText('200%')).toBeInTheDocument();
    });

    it('hydrates profile points when switching to sub-hourly interval and handles resample warning overlay', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();

      const subHourlyProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '00:10': 120,
          '01:00': 200,
        }
      };

      const { unmount } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const intervalSelect = screen.getByRole('combobox') as HTMLSelectElement;

      // Select 30 minutes on 1h profile -> hydrates keys and calls onUpdateProfile
      fireEvent.change(intervalSelect, { target: { value: '30' } });
      expect(onUpdateProfile).toHaveBeenCalled();
      unmount();

      // Render with sub-hourly profile
      render(
        <InteractiveTrafficChart
          profile={subHourlyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const subIntervalSelect = screen.getByRole('combobox') as HTMLSelectElement;
      fireEvent.change(subIntervalSelect, { target: { value: '60' } });

      const warningOverlay = screen.getByTestId('interval-resample-warning-overlay');
      expect(warningOverlay).toBeInTheDocument();

      // Click Cancel on warning overlay
      const cancelBtn = screen.getByTestId('cancel-resample-btn');
      fireEvent.click(cancelBtn);
      expect(screen.queryByTestId('interval-resample-warning-overlay')).not.toBeInTheDocument();

      // Trigger warning again and click Continue
      fireEvent.change(subIntervalSelect, { target: { value: '60' } });
      const confirmBtn = screen.getByTestId('confirm-resample-btn');
      act(() => {
        fireEvent.click(confirmBtn);
        fireEvent.click(confirmBtn);
      });

      expect(onUpdateProfile).toHaveBeenCalled();
      expect(screen.queryByTestId('interval-resample-warning-overlay')).not.toBeInTheDocument();
    });

    it('hydrates missing sub-hourly keys on pointer down when intervalMinutes < 60', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();

      const subHourlyProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '00:10': 120,
          '01:00': 200,
        }
      };

      const { container } = render(
        <InteractiveTrafficChart
          profile={subHourlyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const targetCircles = container.querySelectorAll('circle.cursor-ns-resize');
      if (targetCircles.length > 0) {
        fireEvent.pointerDown(targetCircles[0], { clientX: 100, clientY: 120, pointerId: 1 });
        expect(onUpdateProfile).toHaveBeenCalled();
      }
    });

    it('triggers onPointerDown on point indicator circle', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const { container } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      // Circle at index 1 is the visible point indicator dot with r=3
      const targetCircles = container.querySelectorAll('circle.cursor-ns-resize');
      if (targetCircles.length > 1) {
        fireEvent.pointerDown(targetCircles[1], { clientX: 100, clientY: 120, pointerId: 1 });
        expect(targetCircles[1]).toBeInTheDocument();
      }
    });

    it('renders interactive chart with active simulation dot, title input, and pointer interaction', async () => {
      useFlowStore.setState({ isSimulating: true });
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const { container } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={true}
          currentMinuteIndex={60}
          isRed={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      expect(screen.getByDisplayValue('Standard E-Commerce Traffic')).toBeInTheDocument();
      expect(screen.getByTestId('interactive-active-traffic-dot')).toBeInTheDocument();
      expect(screen.getByTestId('chart-edit-lock-notice')).toBeInTheDocument();

      const nameInput = screen.getByDisplayValue('Standard E-Commerce Traffic');
      expect(nameInput).toBeDisabled();
      fireEvent.change(nameInput, { target: { value: 'New Profile Name' } });
      expect(onUpdateName).not.toHaveBeenCalled();
      expect(screen.getByRole('combobox')).toBeDisabled();
      expect(container.querySelectorAll('circle.cursor-ns-resize')).toHaveLength(0);

      const overlayRect = screen.getByTestId('interactive-chart-canvas-overlay');
      fireEvent.keyDown(overlayRect, { key: 'ArrowRight' });
      expect(screen.getByTestId('interactive-hover-minute-indicator')).toBeInTheDocument();
      fireEvent.keyDown(overlayRect, { key: 'ArrowUp' });
      expect(onUpdatePoint).not.toHaveBeenCalled();
      await act(async () => {
        fireEvent.pointerMove(overlayRect, { clientX: 150, clientY: 50, bubbles: true });
        await flushAnimationFrame();
      });
      expect(screen.getByTestId('interactive-hover-minute-indicator')).toBeInTheDocument();
      await act(async () => {
        fireEvent.pointerLeave(overlayRect);
      });
      expect(screen.queryByTestId('interactive-hover-minute-indicator')).not.toBeInTheDocument();
    });

    it('keeps the active traffic dot visible with paused styling while simulation is paused', () => {
      useFlowStore.setState({ isSimulating: false, isPaused: true });

      render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={true}
          currentMinuteIndex={720}
          isRed={false}
          onUpdatePoint={vi.fn()}
          onUpdateName={vi.fn()}
        />
      );

      const dot = screen.getByTestId('interactive-active-traffic-dot');
      expect(dot).toBeInTheDocument();
      expect(dot.getAttribute('data-paused')).toBe('true');
      expect(dot.querySelector('.fill-amber-400')).not.toBeNull();
    });

    it('hides the mini active dot when idle and shows paused styling when paused', () => {
      useFlowStore.setState({ isSimulating: false, isPaused: false });
      const { unmount } = render(
        <MiniCurvePreview profile={dummyProfile} isApplied={true} currentMinuteIndex={720} />
      );
      expect(screen.queryByTestId('mini-active-traffic-dot')).not.toBeInTheDocument();
      unmount();

      useFlowStore.setState({ isSimulating: false, isPaused: true });
      render(
        <MiniCurvePreview profile={dummyProfile} isApplied={true} currentMinuteIndex={720} />
      );
      const dot = screen.getByTestId('mini-active-traffic-dot');
      expect(dot.getAttribute('data-paused')).toBe('true');
      expect(dot.querySelector('.fill-amber-400')).not.toBeNull();
    });

    it('keeps the simulation dot during hover and shows a user drag indicator', async () => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
      const onUpdatePoint = vi.fn();
      const { container } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={true}
          currentMinuteIndex={720}
          currentTraffic={1234}
          isRed={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={vi.fn()}
        />
      );

      expect(screen.getByTestId('interactive-active-traffic-dot')).toBeInTheDocument();
      expect(screen.getByTestId('chart-simulation-readout').textContent).toContain(
        `${(1234).toLocaleString()} req/min`
      );

      const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
      await act(async () => {
        fireEvent.pointerMove(overlay, { clientX: 150, clientY: 50, bubbles: true });
        await flushAnimationFrame();
      });
      expect(screen.getByTestId('interactive-hover-minute-indicator')).toBeInTheDocument();
      expect(screen.getByTestId('interactive-active-traffic-dot')).toBeInTheDocument();
      expect(container.querySelectorAll('circle.cursor-ns-resize')).toHaveLength(0);

      await act(async () => {
        useFlowStore.setState({ isSimulating: false, isPaused: true });
      });
      const circles = container.querySelectorAll('circle.cursor-ns-resize');
      expect(circles.length).toBeGreaterThan(0);
      await act(async () => {
        fireEvent.pointerDown(circles[0], { clientX: 100, clientY: 120, pointerId: 1 });
      });
      expect(screen.getByTestId('interactive-user-drag-indicator')).toBeInTheDocument();
      expect(screen.getByTestId('interactive-active-traffic-dot')).toBeInTheDocument();
    });

    it('renders live simulation readout with light-theme status styling', () => {
      useFlowStore.setState({ isSimulating: true, isPaused: false });
      render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="light"
          isApplied={true}
          currentMinuteIndex={720}
          currentTraffic={2500}
          isRed={false}
          onUpdatePoint={vi.fn()}
          onUpdateName={vi.fn()}
        />
      );

      const readout = screen.getByTestId('chart-simulation-readout');
      expect(readout.textContent).toContain('Live');
      expect(readout.className).toContain('bg-emerald-50');
    });

    it('renders in light mode with pointer down, move, and up dragging', () => {
      useFlowStore.setState({ isSimulating: false });
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const { container } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="light"
          isApplied={false}
          currentHourIndex={12}
          isRed={true}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const chartSvg = container.querySelector('svg[viewBox="0 0 680 280"]')!;
      fireEvent.pointerMove(chartSvg, { clientX: 150, clientY: 100 });

      const targetCircles = container.querySelectorAll('circle.cursor-ns-resize');
      if (targetCircles.length > 0) {
        fireEvent.pointerDown(targetCircles[0], { clientX: 100, clientY: 120, pointerId: 1 });
        fireEvent.pointerMove(targetCircles[0], { clientX: 100, clientY: 80, pointerId: 1 });
        expect(onUpdatePoint).toHaveBeenCalled();

        fireEvent.pointerUp(targetCircles[0], { pointerId: 1 });
      }
    });

    it('covers zoomScale <= 100 100% width style, currentHourIndex fallback in InteractiveTrafficChart, and pointer up when not dragging', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const { container } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={true}
          currentHourIndex={3}
          isRed={true}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const chartSvg = container.querySelector('svg[viewBox="0 0 680 280"]')!;
      expect(chartSvg).toBeInTheDocument();

      // Pointer up when draggingHour is null
      fireEvent.pointerUp(chartSvg, { pointerId: 1 });

      // Pointer move when draggingHour is null (should not call onUpdatePoint)
      fireEvent.pointerMove(chartSvg, { clientX: 100, clientY: 100 });
      expect(onUpdatePoint).not.toHaveBeenCalled();
    });

    it('covers interval change without onUpdateProfile callback and non-60m interval dropdown changes', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const { unmount } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const selectEl = screen.getByRole('combobox') as HTMLSelectElement;
      // Change to 30 min interval without passing onUpdateProfile prop
      fireEvent.change(selectEl, { target: { value: '30' } });
      expect(selectEl.value).toBe('30');
      unmount();

      // Test with profile that already has intermediate 30m key '00:30'
      const profileWith30mKey: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '00:30': 150,
          '01:00': 200,
        },
      };

      render(
        <InteractiveTrafficChart
          profile={profileWith30mKey}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const selectEl2 = screen.getByRole('combobox') as HTMLSelectElement;
      // Changing to 30 should not prompt warning overlay since keys exist
      fireEvent.change(selectEl2, { target: { value: '30' } });
      expect(screen.queryByTestId('interval-resample-warning-overlay')).not.toBeInTheDocument();
    });

    it('covers InteractiveTrafficChart resample confirm without onUpdateProfile, pointer down on < 60m interval without onUpdateProfile, and isRed active simulation state', async () => {
      useFlowStore.setState({ isSimulating: true });
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const subHourlyProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '00:10': 120,
          '01:00': 200,
        },
      };

      const { container } = render(
        <InteractiveTrafficChart
          profile={subHourlyProfile}
          colorMode="dark"
          isApplied={true}
          currentMinuteIndex={0}
          isRed={true}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      expect(screen.getByTestId('interactive-active-traffic-dot')).toBeInTheDocument();
      expect(screen.getByTestId('chart-edit-lock-notice')).toBeInTheDocument();
      expect(screen.getByRole('combobox')).toBeDisabled();

      // Pointer down is locked while running
      expect(container.querySelectorAll('circle.cursor-ns-resize')).toHaveLength(0);

      await act(async () => {
        useFlowStore.setState({ isSimulating: false, isPaused: false });
      });

      // Pointer down on first circle when intervalMinutes < 60 without onUpdateProfile prop
      const targetCircles = container.querySelectorAll('circle.cursor-ns-resize');
      if (targetCircles.length > 0) {
        fireEvent.pointerDown(targetCircles[0], { clientX: 100, clientY: 120, pointerId: 1 });
      }

      // Switch to 60m to trigger resample warning overlay and click confirm without onUpdateProfile
      const selectEl = screen.getByRole('combobox') as HTMLSelectElement;
      fireEvent.change(selectEl, { target: { value: '60' } });

      const confirmBtn = screen.getByTestId('confirm-resample-btn');
      fireEvent.click(confirmBtn);
      expect(screen.queryByTestId('interval-resample-warning-overlay')).not.toBeInTheDocument();
    });

    it('covers zoomScale > 100 explicit pixel width styling and 10m interval key linear interpolation hydration loop', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();

      // Profile with only 00:00 and 01:00 keys
      const hourlyProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '01:00': 300,
        },
      };

      const { container } = render(
        <InteractiveTrafficChart
          profile={hourlyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      // 1. Zoom slider to 200% -> zoomScale > 100 triggers pixel width styling
      const zoomSlider = screen.getByRole('slider');
      fireEvent.change(zoomSlider, { target: { value: '200' } });

      const chartSvg = container.querySelector('svg[viewBox="0 0 1360 280"]');
      expect(chartSvg).toBeInTheDocument();
      expect(chartSvg?.getAttribute('style')).toContain('width: 1360px');

      // 2. Select 10m interval -> triggers 10m interval key interpolation hydration loop
      const selectEl = screen.getByRole('combobox') as HTMLSelectElement;
      fireEvent.change(selectEl, { target: { value: '10' } });

      expect(onUpdateProfile).toHaveBeenCalled();
      const hydratedHourly = onUpdateProfile.mock.calls[0][0].hourly;
      expect(hydratedHourly['00:10']).toBeDefined();
      expect(hydratedHourly['00:30']).toBeDefined();
    });

    it('covers pointer move and leave while draggingHour is active, and hover tooltip in light mode', async () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const { container } = render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="light"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const overlayRect = screen.getByTestId('interactive-chart-canvas-overlay');

      // 1. Hover in light mode to cover lines 585 & 595 (colorMode === 'dark' false branch in tooltip)
      await act(async () => {
        fireEvent.pointerMove(overlayRect, { clientX: 150, clientY: 50, bubbles: true });
        await flushAnimationFrame();
      });
      expect(screen.getByTestId('interactive-hover-minute-indicator')).toBeInTheDocument();

      // 2. Start dragging a point
      const targetCircles = container.querySelectorAll('circle.cursor-ns-resize');
      if (targetCircles.length > 0) {
        fireEvent.pointerDown(targetCircles[0], { clientX: 100, clientY: 120, pointerId: 1 });
      }

      // 3. Move and leave overlay rect while draggingHour is active (covers lines 260 and 266 !draggingHour false branches)
      act(() => {
        fireEvent.pointerMove(overlayRect, { clientX: 160, clientY: 60, bubbles: true });
        fireEvent.pointerLeave(overlayRect);
      });

      // Release pointer
      fireEvent.pointerUp(overlayRect, { pointerId: 1 });
    });

    it('covers pointer down on <60m interval when all sub-hourly keys already exist (modified=false) and interval dropdown change to 60m', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();

      // Profile that has all 30m keys for the day
      const complete30mProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {},
      };
      for (let i = 0; i <= 48; i++) {
        const m = Math.min(1440, i * 30);
        const hh = String(Math.floor(m / 60)).padStart(2, '0');
        const mm = String(m % 60).padStart(2, '0');
        complete30mProfile.hourly[`${hh}:${mm}`] = 100;
      }

      const { container } = render(
        <InteractiveTrafficChart
          profile={complete30mProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      // 1. The component auto-detects interval 30m. Pointer down on a circle when all 30m keys already exist
      // Line 233: modified is false, so onUpdateProfile is NOT called
      const targetCircles = container.querySelectorAll('circle.cursor-ns-resize');
      if (targetCircles.length > 0) {
        fireEvent.pointerDown(targetCircles[0], { clientX: 100, clientY: 120, pointerId: 1 });
        expect(onUpdateProfile).not.toHaveBeenCalled();
        fireEvent.pointerUp(targetCircles[0], { pointerId: 1 });
      }

      // 2. Test selecting 60m on a standard profile without subhourly keys (covers line 380 newInterval < 60 false branch)
      const standardProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: { '00:00': 100, '01:00': 200 },
      };

      render(
        <InteractiveTrafficChart
          profile={standardProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const selectEl = screen.getAllByRole('combobox')[1] as HTMLSelectElement;
      // Change to 60 (newInterval = 60, so line 380 newInterval < 60 is false)
      fireEvent.change(selectEl, { target: { value: '60' } });
      expect(selectEl.value).toBe('60');
    });

    it('covers modified=false branch when switching interval to 30m on an already fully populated 30m profile', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();

      const full30mProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {},
      };
      for (let m = 0; m <= 1380; m += 30) {
        const hh = String(Math.floor(m / 60)).padStart(2, '0');
        const mm = String(m % 60).padStart(2, '0');
        full30mProfile.hourly[`${hh}:${mm}`] = 100;
      }

      render(
        <InteractiveTrafficChart
          profile={full30mProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const intervalSelect = screen.getByRole('combobox') as HTMLSelectElement;
      fireEvent.change(intervalSelect, { target: { value: '30' } });
      expect(onUpdateProfile).not.toHaveBeenCalled();
    });

    it('covers handleIntervalChange when newInterval < 60 and onUpdateProfile is undefined on hourly profile', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      const hourlyOnlyProfile: InternetProfileItem = {
        ...dummyProfile,
        hourly: {
          '00:00': 100,
          '01:00': 200,
        },
      };

      render(
        <InteractiveTrafficChart
          profile={hourlyOnlyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const intervalSelect = screen.getByRole('combobox') as HTMLSelectElement;
      fireEvent.change(intervalSelect, { target: { value: '10' } });
      expect(intervalSelect.value).toBe('10');
    });

    it('renders ResampleWarningOverlay directly when pendingInterval is null and when pendingInterval is set', () => {
      const onCancel = vi.fn();
      const onConfirm = vi.fn();

      const { container, rerender } = render(
        <ResampleWarningOverlay
          pendingInterval={null}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      );
      expect(container.firstChild).toBeNull();

      rerender(
        <ResampleWarningOverlay
          pendingInterval={60}
          onCancel={onCancel}
          onConfirm={onConfirm}
        />
      );
      expect(screen.getByTestId('interval-resample-warning-overlay')).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('cancel-resample-btn'));
      expect(onCancel).toHaveBeenCalled();
      fireEvent.click(screen.getByTestId('confirm-resample-btn'));
      expect(onConfirm).toHaveBeenCalled();
    });

    it('hydrates a finer interval from nearest sub-hourly anchors without a warning', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();
      const profile: InternetProfileItem = {
        ...dummyProfile,
        hourly: { '00:00': 0, '00:30': 300, '01:00': 0 },
      };

      render(
        <InteractiveTrafficChart
          profile={profile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const intervalSelect = screen.getByRole('combobox') as HTMLSelectElement;
      expect(intervalSelect.value).toBe('30');
      fireEvent.change(intervalSelect, { target: { value: '10' } });

      expect(screen.queryByTestId('interval-resample-warning-overlay')).not.toBeInTheDocument();
      expect(onUpdateProfile).toHaveBeenCalled();
      const hydrated = onUpdateProfile.mock.calls[0][0].hourly;
      expect(hydrated['00:10']).toBe(100);
      expect(hydrated['00:20']).toBe(200);
      expect(hydrated['00:40']).toBe(200);
      expect(hydrated['00:50']).toBe(100);
    });

    it('resamples a coarser interval to the selected interval instead of always hourly', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();
      const onUpdateProfile = vi.fn();
      const profile: InternetProfileItem = {
        ...dummyProfile,
        hourly: { '00:00': 0, '00:10': 100, '00:20': 200, '00:30': 300, '01:00': 0 },
      };

      render(
        <InteractiveTrafficChart
          profile={profile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
          onUpdateProfile={onUpdateProfile}
        />
      );

      const intervalSelect = screen.getByRole('combobox') as HTMLSelectElement;
      expect(intervalSelect.value).toBe('10');
      fireEvent.change(intervalSelect, { target: { value: '30' } });
      expect(screen.getByText(/30-minute reference points/i)).toBeInTheDocument();
      fireEvent.click(screen.getByTestId('confirm-resample-btn'));

      expect(onUpdateProfile).toHaveBeenCalled();
      const resampled = onUpdateProfile.mock.calls[0][0].hourly;
      expect(Object.keys(resampled)).toHaveLength(47);
      expect(resampled['00:30']).toBe(300);
      expect(resampled['01:00']).toBe(0);
      expect(resampled['00:10']).toBeUndefined();
    });

    it('supports keyboard point selection and value adjustment on the chart overlay', () => {
      const onUpdatePoint = vi.fn();
      const onUpdateName = vi.fn();

      render(
        <InteractiveTrafficChart
          profile={dummyProfile}
          colorMode="dark"
          isApplied={false}
          onUpdatePoint={onUpdatePoint}
          onUpdateName={onUpdateName}
        />
      );

      const overlay = screen.getByTestId('interactive-chart-canvas-overlay');
      fireEvent.keyDown(overlay, { key: 'ArrowRight' });
      expect(screen.getByTestId('interactive-hover-minute-indicator')).toBeInTheDocument();
      fireEvent.keyDown(overlay, { key: 'ArrowUp' });
      expect(onUpdatePoint).toHaveBeenCalledWith('01:00', expect.any(Number));
    });
  });
});

