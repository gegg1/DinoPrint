import { useState } from 'react';

export function App() {
  const [ready] = useState(true);
  return <div>DinoPrint {ready ? 'loading...' : ''}</div>;
}
