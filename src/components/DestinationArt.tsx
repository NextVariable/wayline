/** Decorative city silhouettes. Only draw Shanghai landmarks for a Shanghai trip. */
export function DestinationArt({ cities }: { cities: string[] }) {
  const shanghai = cities.some(city => /^上海市?$/.test(city));
  return <svg aria-hidden="true" viewBox="0 0 320 174" fill="currentColor" preserveAspectRatio="xMidYMax meet">
    <circle cx="212" cy="70" r="43" fill="var(--sun)" />
    <path opacity=".13" d="M0 110Q40 92 92 102T202 93T320 91V139H0Z"/>
    <path opacity=".23" d="M0 139V119h12v-9h16v8h10V99h11v14h10V90h18v13h7V83h16v28h9V94h10V76h9v17h7v21h20V90h13v13h10V71h9v36h48V95h20v13h4V86h13v28h9V98h11v18h5V87h14v26h9v26Z"/>
    {shanghai && <>
      <g fill="none" stroke="currentColor">
        <path d="M118 138 137 100V45m5 0v55l19 38m-22-93V18" strokeWidth="2.5"/>
        <path d="M139 3v130m-4-32-8 37m17-37 9 37m-20-49h13m-13-3h13"/>
      </g>
      <circle cx="139.5" cy="25" r="3.2"/><circle cx="139.5" cy="51" r="9"/>
      <circle cx="139.5" cy="101" r="14"/>
      <path d="M131 98q4-9 13-7m-10-41q2-5 7-4" stroke="var(--sky)" strokeWidth="1.6" fill="none"/>
      <path opacity=".72" fillRule="evenodd" d="M191 138 198 46l14 1 4 91Zm9-87 4 11h2l4-11Z"/>
      <path d="M223 136Q225 81 219 25Q230 18 237 21Q250 65 241 136Z"/>
      <path d="M235 24q6 66-10 105m6-104q7 57-4 86" fill="none" stroke="var(--sky)" opacity=".45"/>
      <path d="M166 135V91h2V77h3V65h3V52h2V37h1v15h2v13h3v12h3v14h2v44Z"/>
    </>}
    <path opacity=".74" d="M0 138v-8h24v-7h8v-7h3v-4h3v4h3v10h18v-8h4v-12h4v-7h4v7h4v12h8v8h9v-16h13v16h19v6h37v-9h25v-10h10v14h15v-21h20v17h12V97h14v22h6v-9h16v13h9v-8h22v11h10v12Z"/>
    <path fill="none" stroke="currentColor" d="M0 140h320m-296 5h43m12 0h37m12 0h23m13 0h124m-198 5h15m16 0h48m10 0h18m11 0h41m-106 6h11m34 0h42m-30 6h16" opacity=".58"/>
    <path fill="none" stroke="currentColor" d="m50 66 5 2 5-5m4-10 6 2 6-6m-2 17 4 1 5-4"/>
  </svg>;
}
