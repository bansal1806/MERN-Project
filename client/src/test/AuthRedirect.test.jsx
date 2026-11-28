import { describe, expect, it } from 'vitest';
import { screen } from '@testing-library/react';
import AuthPage from '../pages/AuthPage';
import { renderPage } from './helpers';

describe('AuthPage for someone already signed in', () => {
  it('sends them to their home page instead of showing the login form', () => {
    renderPage(<AuthPage />, {
      path: '/auth',
      route: '/auth',
      user: { id: 'v1', name: 'Ramesh', role: 'vendor' },
    });
    expect(screen.getByText('Navigated away')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /login as/i })).not.toBeInTheDocument();
  });
});
