import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuth } from '../../auth/AuthContext';
import { LoginPage } from './AuthPage';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  startOAuthLogin: vi.fn(),
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: mocks.useAuth,
}));

vi.mock('../../auth/auth-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../auth/auth-api')>();

  return {
    ...actual,
    startOAuthLogin: mocks.startOAuthLogin,
  };
});

function LocationSearch() {
  const location = useLocation();

  return <output data-testid="location-search">{location.search}</output>;
}

function renderLoginPage(initialEntry = '/login') {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <Routes>
        <Route
          path="/login"
          element={
            <>
              <LoginPage />
              <LocationSearch />
            </>
          }
        />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LoginPage OAuth flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({
      login: vi.fn(),
      verifyTwoFactorLogin: vi.fn(),
    } as unknown as ReturnType<typeof useAuth>);
  });

  afterEach(() => {
    cleanup();
  });

  it('starts Google OAuth from the provider button', () => {
    renderLoginPage();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Continue with Google',
      }),
    );

    expect(mocks.startOAuthLogin).toHaveBeenCalledWith('google');
  });

  it('starts 42 OAuth from the provider button', () => {
    renderLoginPage();

    fireEvent.click(
      screen.getByRole('button', {
        name: 'Continue with 42',
      }),
    );

    expect(mocks.startOAuthLogin).toHaveBeenCalledWith('42');
  });

  it('shows a cancelled OAuth message and removes the query parameter', async () => {
    renderLoginPage('/login?oauth_error=access_denied');

    expect(
      await screen.findByRole('alert'),
    ).toHaveTextContent('Google or 42 sign-in was cancelled.');

    await waitFor(() => {
      expect(screen.getByTestId('location-search')).toHaveTextContent('');
    });
  });

  it('shows a generic message for other OAuth failures', async () => {
    renderLoginPage('/login?oauth_error=oauth_failed');

    expect(await screen.findByRole('alert')).toHaveTextContent(
      "We couldn't complete Google or 42 sign-in. Please try again.",
    );
  });
});
