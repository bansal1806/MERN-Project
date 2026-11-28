import { describe, expect, it, vi } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import ListingEditor from '../components/ListingEditor';
import { mockApi } from './helpers';

const categories = [{ id: 'c1', name: 'Seating' }];

describe('ListingEditor', () => {
  it('creates a rental with a bulk price tier', async () => {
    const calls = mockApi({ 'POST /vendor/listings': (body) => ({ id: 'l1', ...body }) });
    const onSaved = vi.fn();
    render(<ListingEditor categories={categories} onSaved={onSaved} />);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText('Category'), 'c1');
    await user.type(screen.getByLabelText('Title'), 'Chiavari chair');
    await user.clear(screen.getByLabelText('Units in stock'));
    await user.type(screen.getByLabelText('Units in stock'), '200');
    await user.type(screen.getByLabelText('Price per day (₹)'), '60');
    await user.click(screen.getByRole('button', { name: /add bulk price/i }));
    await user.type(screen.getByLabelText('Minimum quantity'), '50');
    await user.type(screen.getByLabelText('Bulk price per day'), '50');
    await user.click(screen.getByRole('button', { name: /submit for review/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalled());
    const post = calls.find((c) => c.method === 'POST');
    expect(post.body).toMatchObject({
      type: 'rental',
      categoryId: 'c1',
      quantity: 200,
      pricePerDay: 6000,
      bulkPricing: [{ minQty: 50, pricePerDay: 5000 }],
    });
  });

  it('refuses a bulk price that is not cheaper', async () => {
    const calls = mockApi({});
    render(<ListingEditor categories={categories} onSaved={vi.fn()} />);
    const user = userEvent.setup();

    await user.selectOptions(screen.getByLabelText('Category'), 'c1');
    await user.type(screen.getByLabelText('Title'), 'Sofa');
    await user.type(screen.getByLabelText('Price per day (₹)'), '100');
    await user.click(screen.getByRole('button', { name: /add bulk price/i }));
    await user.type(screen.getByLabelText('Minimum quantity'), '5');
    await user.type(screen.getByLabelText('Bulk price per day'), '150');
    await user.click(screen.getByRole('button', { name: /submit for review/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent(/lower than the normal price/);
    expect(calls).toHaveLength(0);
  });

  it('edits an existing listing with PATCH and without the type', async () => {
    const calls = mockApi({ 'PATCH /vendor/listings/l9': (body) => ({ id: 'l9', title: body.title }) });
    const onSaved = vi.fn();
    const listing = {
      id: 'l9',
      type: 'rental',
      status: 'rejected',
      categoryId: 'c1',
      title: 'Old title',
      quantity: 4,
      pricePerDay: 150000,
      images: [{ url: 'https://img/sofa.jpg' }],
    };
    render(<ListingEditor categories={categories} listing={listing} onSaved={onSaved} onCancel={vi.fn()} />);
    const user = userEvent.setup();

    expect(screen.getByText(/sends this listing back for review/)).toBeInTheDocument();
    expect(screen.getByLabelText('Type')).toBeDisabled();
    await user.clear(screen.getByLabelText('Title'));
    await user.type(screen.getByLabelText('Title'), 'Velvet sofa');
    await user.click(screen.getByRole('button', { name: /save changes/i }));

    await waitFor(() => expect(onSaved).toHaveBeenCalledWith({ id: 'l9', title: 'Velvet sofa' }));
    const patch = calls.find((c) => c.method === 'PATCH');
    expect(patch.body).not.toHaveProperty('type');
    expect(patch.body).toMatchObject({
      title: 'Velvet sofa',
      pricePerDay: 150000,
      images: [{ url: 'https://img/sofa.jpg' }],
    });
  });
});
