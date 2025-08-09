import React, { ReactElement } from 'react';
import { render, RenderOptions } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { vi } from 'vitest';
import { Toaster } from 'react-hot-toast';

// Custom render function that includes providers
const AllTheProviders = ({ children }: { children: React.ReactNode }) => {
  return (
    <>
      {children}
      <Toaster />
    </>
  );
};

const customRender = (
  ui: ReactElement,
  options?: Omit<RenderOptions, 'wrapper'>
) => {
  const user = userEvent.setup();
  
  return {
    user,
    ...render(ui, { wrapper: AllTheProviders, ...options }),
  };
};

// Export custom render as default render
export { customRender as render };

// Re-export everything from React Testing Library
export * from '@testing-library/react';
export { userEvent };

// Custom matchers and utilities
export const expectToBeVisible = (element: HTMLElement | null) => {
  expect(element).toBeInTheDocument();
  expect(element).toBeVisible();
};

export const expectToHaveClasses = (element: HTMLElement | null, classes: string[]) => {
  classes.forEach(className => {
    expect(element).toHaveClass(className);
  });
};

// Utility to wait for loading states to complete
export const waitForLoadingToFinish = async (container: HTMLElement) => {
  const { findByText, queryByText } = await import('@testing-library/react');
  
  // Wait for loading indicators to disappear
  await waitFor(() => {
    expect(queryByText('Loading')).not.toBeInTheDocument();
    expect(queryByText('loading')).not.toBeInTheDocument();
    expect(container.querySelector('.animate-spin')).not.toBeInTheDocument();
  });
};

// Mock server data generators
export const createMockServer = (overrides = {}) => ({
  id: Math.random().toString(36).substr(2, 9),
  name: 'Test Server',
  ip: '192.168.1.100',
  ...overrides,
});

export const createMockDnsResult = (overrides = {}) => ({
  serverId: '1',
  serverName: 'Test Server',
  expectedIP: '192.168.1.100',
  actualIPs: ['93.184.216.34'],
  matches: false,
  error: null,
  ...overrides,
});

export const createMockDnsResponse = (overrides = {}) => ({
  domain: 'example.com',
  timestamp: new Date(),
  results: [createMockDnsResult()],
  ...overrides,
});

// Form interaction helpers
export const fillServerForm = async (user: ReturnType<typeof userEvent.setup>, name: string, ip: string) => {
  const nameInput = screen.getByLabelText(/server name/i);
  const ipInput = screen.getByLabelText(/ip address/i);
  
  await user.clear(nameInput);
  await user.type(nameInput, name);
  
  await user.clear(ipInput);
  await user.type(ipInput, ip);
};

export const submitForm = async (user: ReturnType<typeof userEvent.setup>, formTestId?: string) => {
  const submitButton = formTestId 
    ? screen.getByRole('button', { name: /add server|submit/i })
    : screen.getByRole('button', { name: /add server|submit/i });
  
  await user.click(submitButton);
};

// Component testing utilities
export const mockComponent = (name: string) => {
  return vi.fn(({ children, ...props }) => (
    <div data-testid={`mock-${name.toLowerCase()}`} {...props}>
      {children}
    </div>
  ));
};

// Network request helpers
export const mockApiError = (status: number, message: string) => {
  return {
    response: {
      status,
      json: () => Promise.resolve({ error: message }),
    },
  };
};

// Toast verification helpers
export const expectToastSuccess = () => {
  const toast = vi.mocked(require('react-hot-toast').default);
  expect(toast.success).toHaveBeenCalled();
};

export const expectToastError = () => {
  const toast = vi.mocked(require('react-hot-toast').default);
  expect(toast.error).toHaveBeenCalled();
};

// Accessibility helpers
export const checkAccessibility = async (container: HTMLElement) => {
  // Check for basic accessibility attributes
  const buttons = container.querySelectorAll('button');
  const inputs = container.querySelectorAll('input');
  const labels = container.querySelectorAll('label');
  
  // Buttons should have accessible names
  buttons.forEach(button => {
    expect(
      button.getAttribute('aria-label') || 
      button.textContent ||
      button.getAttribute('title')
    ).toBeTruthy();
  });
  
  // Inputs should have labels
  inputs.forEach(input => {
    const id = input.getAttribute('id');
    if (id) {
      const label = container.querySelector(`label[for="${id}"]`);
      expect(label).toBeInTheDocument();
    }
  });
};

// Animation and transition helpers
export const skipAnimations = () => {
  const style = document.createElement('style');
  style.textContent = `
    *, *::before, *::after {
      animation-duration: 0.01ms !important;
      animation-delay: 0.01ms !important;
      transition-duration: 0.01ms !important;
      transition-delay: 0.01ms !important;
    }
  `;
  document.head.appendChild(style);
  
  return () => document.head.removeChild(style);
};

// Local storage helpers for testing
export const mockLocalStorage = () => {
  const localStorageMock = {
    getItem: vi.fn(),
    setItem: vi.fn(),
    removeItem: vi.fn(),
    clear: vi.fn(),
    length: 0,
    key: vi.fn(),
  };
  
  Object.defineProperty(window, 'localStorage', {
    value: localStorageMock,
  });
  
  return localStorageMock;
};

// Custom hooks testing
export const renderHook = (hook: () => any, options?: { wrapper?: React.ComponentType }) => {
  let result: any;
  
  const TestComponent = () => {
    result = hook();
    return null;
  };
  
  const Wrapper = options?.wrapper || AllTheProviders;
  
  const renderResult = render(<TestComponent />, { wrapper: Wrapper });
  
  return {
    result: { current: result },
    rerender: renderResult.rerender,
    unmount: renderResult.unmount,
  };
};

// Clipboard testing helper
export const mockClipboard = () => {
  const mockWriteText = vi.fn().mockResolvedValue(undefined);
  const mockReadText = vi.fn().mockResolvedValue('');
  
  Object.defineProperty(navigator, 'clipboard', {
    value: {
      writeText: mockWriteText,
      readText: mockReadText,
    },
    configurable: true,
  });
  
  return { mockWriteText, mockReadText };
};

// Screen size testing helpers
export const setScreenSize = (width: number, height: number) => {
  Object.defineProperty(window, 'innerWidth', {
    writable: true,
    configurable: true,
    value: width,
  });
  Object.defineProperty(window, 'innerHeight', {
    writable: true,
    configurable: true,
    value: height,
  });
  
  // Trigger resize event
  window.dispatchEvent(new Event('resize'));
};

// Wait for specific conditions
export const waitFor = async (callback: () => void | Promise<void>, timeout = 5000) => {
  const { waitFor: rtlWaitFor } = await import('@testing-library/react');
  return rtlWaitFor(callback, { timeout });
};

// Import screen for convenience
export { screen, waitFor as rtlWaitFor } from '@testing-library/react';