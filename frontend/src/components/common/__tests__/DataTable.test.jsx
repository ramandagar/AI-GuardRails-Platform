import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, within } from '@testing-library/react';
import DataTable from '../DataTable';

const columns = [
  { header: 'Name', accessor: 'name', sortable: true },
  { header: 'Status', accessor: 'status' },
  { header: 'Score', accessor: 'score', sortable: true },
];

const sampleData = [
  { id: '1', name: 'Alpha Agent', status: 'active', score: 85 },
  { id: '2', name: 'Beta Agent', status: 'inactive', score: 42 },
  { id: '3', name: 'Gamma Agent', status: 'active', score: 91 },
];

describe('DataTable', () => {
  describe('rendering data', () => {
    it('renders column headers', () => {
      render(<DataTable columns={columns} data={sampleData} />);
      expect(screen.getByText('Name')).toBeInTheDocument();
      expect(screen.getByText('Status')).toBeInTheDocument();
      expect(screen.getByText('Score')).toBeInTheDocument();
    });

    it('renders cell values', () => {
      render(<DataTable columns={columns} data={sampleData} />);
      expect(screen.getByText('Alpha Agent')).toBeInTheDocument();
      expect(screen.getByText('Beta Agent')).toBeInTheDocument();
      expect(screen.getByText('Gamma Agent')).toBeInTheDocument();
    });

    it('renders custom cell content via render function', () => {
      const customColumns = [
        { header: 'Name', accessor: 'name' },
        {
          header: 'Status',
          accessor: 'status',
          render: (row) => <span data-testid={`status-${row.id}`}>Custom {row.status}</span>,
        },
      ];
      render(<DataTable columns={customColumns} data={sampleData} />);
      expect(screen.getByTestId('status-1')).toHaveTextContent('Custom active');
    });

    it('renders dash for null/undefined values', () => {
      const dataWithNull = [{ id: '1', name: 'Test', status: null }];
      render(<DataTable columns={columns} data={dataWithNull} />);
      const rows = screen.getAllByRole('row');
      // First row is header, second is data
      const dataRow = rows[1];
      const cells = within(dataRow).getAllByRole('cell');
      // Status cell (index 1) should show '-'
      expect(cells[1]).toHaveTextContent('-');
    });
  });

  describe('empty state', () => {
    it('shows empty state when data is empty', () => {
      render(<DataTable columns={columns} data={[]} />);
      expect(screen.getByText('No data found')).toBeInTheDocument();
      expect(screen.getByText('There are no items to display.')).toBeInTheDocument();
    });

    it('shows custom empty title and description', () => {
      render(
        <DataTable
          columns={columns}
          data={[]}
          emptyTitle="No agents"
          emptyDescription="Create your first agent to get started."
        />
      );
      expect(screen.getByText('No agents')).toBeInTheDocument();
      expect(screen.getByText('Create your first agent to get started.')).toBeInTheDocument();
    });
  });

  describe('loading state', () => {
    it('renders skeleton rows when loading', () => {
      const { container } = render(<DataTable columns={columns} data={[]} loading={true} />);
      const skeletons = container.querySelectorAll('.skeleton');
      // 5 skeleton rows x 3 columns = 15 skeletons
      expect(skeletons.length).toBe(15);
    });

    it('still renders headers when loading', () => {
      render(<DataTable columns={columns} data={[]} loading={true} />);
      expect(screen.getByText('Name')).toBeInTheDocument();
      expect(screen.getByText('Status')).toBeInTheDocument();
    });
  });

  describe('sorting', () => {
    it('sorts data ascending on first click of sortable column', () => {
      render(<DataTable columns={columns} data={sampleData} pagination={false} />);
      const nameHeader = screen.getByText('Name');
      fireEvent.click(nameHeader);

      const rows = screen.getAllByRole('row');
      // Row 0 is header, rows 1-3 are data
      const firstDataCell = within(rows[1]).getAllByRole('cell')[0];
      expect(firstDataCell).toHaveTextContent('Alpha Agent');
      const secondDataCell = within(rows[2]).getAllByRole('cell')[0];
      expect(secondDataCell).toHaveTextContent('Beta Agent');
      const thirdDataCell = within(rows[3]).getAllByRole('cell')[0];
      expect(thirdDataCell).toHaveTextContent('Gamma Agent');
    });

    it('sorts data descending on second click of same column', () => {
      render(<DataTable columns={columns} data={sampleData} pagination={false} />);
      const nameHeader = screen.getByText('Name');
      fireEvent.click(nameHeader); // asc
      fireEvent.click(nameHeader); // desc

      const rows = screen.getAllByRole('row');
      const firstDataCell = within(rows[1]).getAllByRole('cell')[0];
      expect(firstDataCell).toHaveTextContent('Gamma Agent');
      const secondDataCell = within(rows[2]).getAllByRole('cell')[0];
      expect(secondDataCell).toHaveTextContent('Beta Agent');
      const thirdDataCell = within(rows[3]).getAllByRole('cell')[0];
      expect(thirdDataCell).toHaveTextContent('Alpha Agent');
    });

    it('sorts numeric columns correctly', () => {
      render(<DataTable columns={columns} data={sampleData} pagination={false} />);
      const scoreHeader = screen.getByText('Score');
      fireEvent.click(scoreHeader); // asc

      const rows = screen.getAllByRole('row');
      const firstScoreCell = within(rows[1]).getAllByRole('cell')[2];
      expect(firstScoreCell).toHaveTextContent('42');
      const lastScoreCell = within(rows[3]).getAllByRole('cell')[2];
      expect(lastScoreCell).toHaveTextContent('91');
    });

    it('does not sort when clicking non-sortable column', () => {
      render(<DataTable columns={columns} data={sampleData} pagination={false} />);
      const statusHeader = screen.getByText('Status');
      fireEvent.click(statusHeader);

      // Order should remain unchanged
      const rows = screen.getAllByRole('row');
      const firstDataCell = within(rows[1]).getAllByRole('cell')[0];
      expect(firstDataCell).toHaveTextContent('Alpha Agent');
    });

    it('shows sort indicator on active sort column', () => {
      const { container } = render(<DataTable columns={columns} data={sampleData} />);
      const nameHeader = screen.getByText('Name').closest('th');
      fireEvent.click(nameHeader);
      // After sorting by name ascending, should show ChevronUp (svg icon)
      const svg = nameHeader.querySelector('svg');
      expect(svg).toBeInTheDocument();
    });
  });

  describe('pagination', () => {
    const manyItems = Array.from({ length: 25 }, (_, i) => ({
      id: String(i + 1),
      name: `Agent ${String(i + 1).padStart(2, '0')}`,
      status: 'active',
      score: 50 + i,
    }));

    it('shows pagination when data exceeds pageSize', () => {
      render(<DataTable columns={columns} data={manyItems} pageSize={10} />);
      expect(screen.getByText('Showing 1 to 10 of 25 results')).toBeInTheDocument();
    });

    it('does not show pagination when data fits in one page', () => {
      render(<DataTable columns={columns} data={sampleData} pageSize={10} />);
      expect(screen.queryByText(/Showing/)).not.toBeInTheDocument();
    });

    it('navigates to next page', () => {
      render(<DataTable columns={columns} data={manyItems} pageSize={10} />);
      // Find the next button (ChevronRight) - it's the last button in the pagination
      const nextButton = screen.getByText('2');
      fireEvent.click(nextButton);
      expect(screen.getByText('Showing 11 to 20 of 25 results')).toBeInTheDocument();
    });

    it('disables previous button on first page', () => {
      render(<DataTable columns={columns} data={manyItems} pageSize={10} />);
      // The prev button is the first button in pagination area
      const paginationDiv = screen.getByText(/Showing/).closest('div');
      const buttons = paginationDiv.parentElement.querySelectorAll('button');
      // First button is prev
      expect(buttons[0]).toBeDisabled();
    });

    it('disables next button on last page', () => {
      render(<DataTable columns={columns} data={manyItems} pageSize={10} />);
      // Navigate to last page
      fireEvent.click(screen.getByText('3'));
      const paginationDiv = screen.getByText(/Showing/).closest('div');
      const buttons = paginationDiv.parentElement.querySelectorAll('button');
      // Last button is next
      expect(buttons[buttons.length - 1]).toBeDisabled();
    });

    it('respects custom pageSize', () => {
      render(<DataTable columns={columns} data={manyItems} pageSize={5} />);
      expect(screen.getByText('Showing 1 to 5 of 25 results')).toBeInTheDocument();
    });
  });

  describe('row click', () => {
    it('calls onRowClick with the row data when a row is clicked', () => {
      const onRowClick = vi.fn();
      render(<DataTable columns={columns} data={sampleData} onRowClick={onRowClick} />);
      const rows = screen.getAllByRole('row');
      fireEvent.click(rows[1]); // First data row
      expect(onRowClick).toHaveBeenCalledTimes(1);
      expect(onRowClick).toHaveBeenCalledWith(sampleData[0]);
    });

    it('does not throw when onRowClick is not provided', () => {
      render(<DataTable columns={columns} data={sampleData} />);
      const rows = screen.getAllByRole('row');
      expect(() => fireEvent.click(rows[1])).not.toThrow();
    });
  });

  describe('pagination disabled', () => {
    it('shows all data when pagination is false', () => {
      const manyItems = Array.from({ length: 25 }, (_, i) => ({
        id: String(i + 1),
        name: `Agent ${i + 1}`,
        status: 'active',
        score: 50,
      }));
      render(<DataTable columns={columns} data={manyItems} pagination={false} />);
      // All 25 items should be visible, plus header row = 26 rows
      const rows = screen.getAllByRole('row');
      expect(rows.length).toBe(26);
    });
  });
});
