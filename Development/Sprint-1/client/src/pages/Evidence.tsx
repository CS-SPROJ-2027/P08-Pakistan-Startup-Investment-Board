/**
 * UC-016 (A1): Shows the spreadsheet a memo claim came from,
 * with the source cell highlighted.
 */
import { useEffect, useRef, useState } from 'react';
import { Link, useParams, useSearchParams } from 'react-router-dom';
import { apiRequest } from '../api';

interface Sheet {
  name: string;
  rows: string[][];
}

// "C3" -> { column: 2, row: 3 } (column counted from 0, row as shown in Excel)
function parseAddress(address: string) {
  const letters = address.replace(/\d/g, '');
  let column = 0;
  for (const letter of letters) {
    column = column * 26 + (letter.codePointAt(0)! - 64);
  }
  return { column: column - 1, row: Number(address.replace(/[A-Z]/g, '')) };
}

function Evidence() {
  const { id, documentId } = useParams();
  const [searchParams] = useSearchParams();
  const [fileName, setFileName] = useState('');
  const [sheets, setSheets] = useState<Sheet[]>([]);
  const [error, setError] = useState('');
  const highlighted = useRef<HTMLTableCellElement>(null);

  // the cell looks like "Income Statement!C3"
  const cell = searchParams.get('cell') || '';
  const sheetName = cell.slice(0, cell.lastIndexOf('!'));
  const target = parseAddress(cell.slice(cell.lastIndexOf('!') + 1));

  useEffect(() => {
    apiRequest(`/startups/${id}/documents/${documentId}`)
      .then((data) => {
        setFileName(data.fileName);
        setSheets(data.sheets);
      })
      .catch((err: Error) => setError(err.message));
  }, [id, documentId]);

  // scroll to the highlighted cell once the table is shown
  useEffect(() => {
    highlighted.current?.scrollIntoView({ block: 'center' });
  }, [sheets]);

  const sheet = sheets.find((s) => s.name === sheetName) || sheets[0];
  // column letters and row numbers, the same as in Excel
  const columns = sheet?.rows[0]?.map((_, c) => String.fromCodePoint(65 + c)) || [];
  const rows = sheet?.rows.map((values, r) => ({ number: r + 1, values })) || [];

  return (
    <div>
      <h2>Source: {fileName}</h2>
      <p className="muted">
        Sheet "{sheetName}", cell {cell.slice(cell.lastIndexOf('!') + 1)} is highlighted.{' '}
        <Link to={`/startups/${id}/memo`}>Back to memo</Link>
      </p>
      {error && <p className="error">{error}</p>}

      {sheet && (
        <table>
          <thead>
            <tr>
              <th></th>
              {columns.map((letter) => (
                <th key={letter}>{letter}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.number}>
                <th>{row.number}</th>
                {columns.map((letter, c) => {
                  const isTarget = sheet.name === sheetName && row.number === target.row && c === target.column;
                  return (
                    <td key={letter} className={isTarget ? 'evidence' : ''} ref={isTarget ? highlighted : null}>
                      {row.values[c]}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

export default Evidence;
