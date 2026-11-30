import { useState } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import Modal from '../components/ui/Modal';
import { UiProvider } from '../context/UiContext';
import { useUi } from '../hooks/useUi';

function Demo() {
  const { toast, ask } = useUi();
  const [answer, setAnswer] = useState('none');
  const run = async () =>
    setAnswer(
      JSON.stringify(await ask({ title: 'Cancel booking?', label: 'Why?', minLength: 3, confirmLabel: 'Yes' })),
    );
  return (
    <>
      <button onClick={run}>Ask</button>
      <button onClick={() => toast('Saved')}>Save</button>
      <p>Answer: {answer}</p>
    </>
  );
}

const renderDemo = () =>
  render(
    <UiProvider>
      <Demo />
    </UiProvider>,
  );

describe('pop-ups and toasts', () => {
  it('shows an error beside the field until the answer is long enough', async () => {
    renderDemo();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Ask' }));
    const field = screen.getByLabelText('Why?');
    await user.type(field, ' a ');
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    expect(screen.getByRole('alert')).toHaveTextContent('at least 3 characters');
    expect(field).toBeInvalid();

    await user.type(field, 'bcd');
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Yes' }));
    expect(await screen.findByText('Answer: "a bcd"')).toBeInTheDocument();
  });

  it('treats Escape as cancel', async () => {
    renderDemo();
    await userEvent.setup().click(screen.getByRole('button', { name: 'Ask' }));
    fireEvent(screen.getByRole('dialog', { name: 'Cancel booking?' }), new Event('cancel', { cancelable: true }));
    expect(await screen.findByText('Answer: null')).toBeInTheDocument();
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('stays open when a file picker inside it is cancelled', () => {
    const onClose = vi.fn();
    render(
      <Modal title="Upload" onClose={onClose}>
        <input type="file" aria-label="Photo" />
      </Modal>,
    );
    fireEvent(screen.getByLabelText('Photo'), new Event('cancel', { bubbles: true }));
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows a repeated toast once and lets people dismiss it', async () => {
    renderDemo();
    const user = userEvent.setup();
    await user.click(screen.getByRole('button', { name: 'Save' }));
    await user.click(screen.getByRole('button', { name: 'Save' }));
    expect(screen.getAllByText('Saved')).toHaveLength(1);
    expect(screen.getByRole('status')).toHaveTextContent('Saved');
    await user.click(screen.getByRole('button', { name: 'Dismiss message' }));
    expect(screen.queryByText('Saved')).not.toBeInTheDocument();
  });
});
