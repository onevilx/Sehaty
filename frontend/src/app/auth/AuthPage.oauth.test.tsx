import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { useAuth } from '../../auth/AuthContext';
import { ApiError } from '../../auth/auth-api';
import { LoginPage } from './AuthPage';

const mocks = vi.hoisted(() => ({
  useAuth: vi.fn(),
  startOAuthLogin: vi.fn(),
  getPendingOAuthTwoFactor: vi.fn(),
  verifyTwoFactorLogin: vi.fn(),
}));

vi.mock('../../auth/AuthContext', () => ({
  useAuth: mocks.useAuth,
}));

vi.mock('../../auth/auth-api', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../auth/auth-api')>();

  return {
    ...actual,
    startOAuthLogin: mocks.startOAuthLogin,
    getPendingOAuthTwoFactor: mocks.getPendingOAuthTwoFactor,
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
        <Route path="/doctor" element={<div>Doctor workspace</div>} />
        <Route path="/admin" element={<div>Admin workspace</div>} />
        <Route path="/reception" element={<div>Reception workspace</div>} />
        <Route path="/dashboard" element={<div>Patient workspace</div>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe('LoginPage OAuth flow', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.useAuth.mockReturnValue({
      login: vi.fn(),
      verifyTwoFactorLogin: mocks.verifyTwoFactorLogin,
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

  it.each([
    ['admin', 'Admin workspace'],
    ['doctor', 'Doctor workspace'],
    ['receptionist', 'Reception workspace'],
    ['patient', 'Patient workspace'],
  ])('resumes OAuth verification and redirects the %s after a valid code', async (role, workspace) => {
    mocks.getPendingOAuthTwoFactor.mockResolvedValue({
      twofa_required: true, challenge_id: 'oauth-challenge',
      expires_at: new Date(Date.now() + 300_000).toISOString(),
    });
    mocks.verifyTwoFactorLogin.mockResolvedValue({ roles: [role] });
    renderLoginPage('/login?oauth_2fa=1');

    expect(await screen.findByLabelText('Digit 1')).toBeInTheDocument();
    expect(mocks.verifyTwoFactorLogin).not.toHaveBeenCalled();
    expect(screen.queryByText(workspace)).not.toBeInTheDocument();

    for (let i = 1; i <= 6; i++) {
      fireEvent.change(screen.getByLabelText(`Digit ${i}`), {
        target: { value: String(i) },
      });
    }
    expect(await screen.findByText(workspace)).toBeInTheDocument();
    expect(mocks.verifyTwoFactorLogin).toHaveBeenCalledWith({
      challenge_id: 'oauth-challenge', code: '123456',
    });
  });

  it('shows an expiry message and allows a fresh login', async () => {
    mocks.getPendingOAuthTwoFactor.mockRejectedValue(new ApiError('Expired', 401));
    renderLoginPage('/login?oauth_2fa=1');
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Verification has expired. Please sign in again.',
    );
    expect(screen.getByLabelText('Email')).toBeInTheDocument();
    expect(mocks.verifyTwoFactorLogin).not.toHaveBeenCalled();
  });

  it('keeps the user on verification after an incorrect code', async () => {
    mocks.getPendingOAuthTwoFactor.mockResolvedValue({
      twofa_required: true, challenge_id: 'oauth-challenge', expires_at: '',
    });
    mocks.verifyTwoFactorLogin.mockRejectedValue(new ApiError('Invalid code', 401));
    renderLoginPage('/login?oauth_2fa=1');
    await screen.findByLabelText('Digit 1');
    for (let i = 1; i <= 6; i++) {
      fireEvent.change(screen.getByLabelText(`Digit ${i}`), {
        target: { value: '0' },
      });
    }
    expect(await screen.findByRole('alert')).toHaveTextContent('Incorrect code. Please try again.');
    expect(screen.queryByText('Doctor workspace')).not.toBeInTheDocument();
    expect(screen.getByLabelText('Digit 1')).toHaveValue('');
  });

  it('removes the OAuth resume marker when switching accounts', async () => {
    mocks.getPendingOAuthTwoFactor.mockResolvedValue({
      twofa_required: true, challenge_id: 'oauth-challenge', expires_at: '',
    });
    renderLoginPage('/login?oauth_2fa=1');
    await screen.findByLabelText('Digit 1');
    fireEvent.click(screen.getByRole('button', { name: 'Use a different account' }));
    expect(await screen.findByLabelText('Email')).toBeInTheDocument();
    await waitFor(() => expect(screen.getByTestId('location-search').textContent).toBe(''));
    expect(screen.queryByLabelText('Digit 1')).not.toBeInTheDocument();
  });

  it('preserves the pending challenge when switching languages', async () => {
    mocks.getPendingOAuthTwoFactor.mockResolvedValue({
      twofa_required: true, challenge_id: 'oauth-challenge', expires_at: '',
    });
    renderLoginPage('/login?oauth_2fa=1');
    await screen.findByLabelText('Digit 1');
    fireEvent.click(screen.getByRole('button', { name: 'Select language' }));
    fireEvent.click(screen.getByRole('option', { name: 'العربية' }));
    expect(screen.getByRole('heading', { name: 'التحقق بخطوتين' })).toBeInTheDocument();
    expect(screen.getByLabelText('الرقم 1')).toBeInTheDocument();
    expect(mocks.getPendingOAuthTwoFactor).toHaveBeenCalledTimes(1);
  });
});
