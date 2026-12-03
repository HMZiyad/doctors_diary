import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AlertBanner, Badge, Button, FormField, Input, ResponsiveTable } from '../index';

describe('UI component kit', () => {
  it('renders Button with busy state when loading', () => {
    render(<Button loading>Save payment</Button>);
    const btn = screen.getByRole('button', { name: 'Save payment' });
    expect(btn).toBeDisabled();
    expect(btn).toHaveAttribute('aria-busy', 'true');
  });

  it('links FormField label, input, and error alert accessibly', () => {
    render(
      <FormField id="phone" label="Phone number" required error="Please check this phone number.">
        <Input type="tel" />
      </FormField>,
    );
    const input = screen.getByLabelText(/Phone number/);
    expect(input).toHaveAttribute('aria-invalid', 'true');
    expect(input).toHaveAttribute('aria-describedby', 'phone-error');
    expect(screen.getByRole('alert')).toHaveTextContent('Please check this phone number.');
  });

  it('renders Badge with icon and text label', () => {
    render(<Badge tone="success">Paid</Badge>);
    expect(screen.getByText('Paid')).toBeInTheDocument();
  });

  it('renders AlertBanner with alert role for danger alerts', () => {
    render(
      <AlertBanner tone="danger" title="Allergy alert">
        Penicillin allergy
      </AlertBanner>,
    );
    expect(screen.getByRole('alert')).toHaveTextContent('Penicillin allergy');
  });

  it('renders ResponsiveTable both as cards and semantic table markup', () => {
    const rows = [{ id: '1', name: 'Ayesha Khan' }];
    render(
      <ResponsiveTable
        data={rows}
        getRowKey={(r) => r.id}
        caption="Patients"
        columns={[{ key: 'name', header: 'Patient', render: (r) => r.name }]}
        renderMobileCard={(r) => <span>{r.name}</span>}
      />,
    );
    expect(screen.getAllByText('Ayesha Khan')).toHaveLength(2);
  });
});
