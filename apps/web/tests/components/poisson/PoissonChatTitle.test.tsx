// @vitest-environment jsdom

import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { PoissonChatTitle } from '../../../src/components/poisson/PoissonChatTitle';

afterEach(cleanup);

describe('PoissonChatTitle (chat head title + ... menu)', () => {
  it('renames from the ... menu', () => {
    const onRename = vi.fn();
    render(<PoissonChatTitle title="Weather page" onRename={onRename} onDelete={vi.fn()} />);
    fireEvent.click(screen.getByTestId('pd-chat-title-more'));
    fireEvent.click(screen.getByTestId('pd-chat-title-rename'));
    const input = document.querySelector('.pd-chat-title__input') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'Weather page v2' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(onRename).toHaveBeenCalledWith('Weather page v2');
  });

  it('deletes only after the confirmation', async () => {
    const onDelete = vi.fn().mockResolvedValue(true);
    render(<PoissonChatTitle title="Weather page" onRename={vi.fn()} onDelete={onDelete} />);
    fireEvent.click(screen.getByTestId('pd-chat-title-more'));
    fireEvent.click(screen.getByTestId('pd-chat-title-delete'));
    expect(onDelete).not.toHaveBeenCalled();
    await act(async () => {
      fireEvent.click(screen.getByTestId('pd-chat-title-delete-confirm'));
    });
    expect(onDelete).toHaveBeenCalledTimes(1);
  });

  it('has no menu for a read-only viewer; offers the expand button only while the canvas is folded', () => {
    const onExpand = vi.fn();
    render(<PoissonChatTitle title="t" readOnly onRename={vi.fn()} canvasCollapsed onExpandCanvas={onExpand} />);
    expect(screen.queryByTestId('pd-chat-title-more')).toBeNull();
    fireEvent.click(screen.getByTestId('pd-expand-canvas'));
    expect(onExpand).toHaveBeenCalled();
  });
});
