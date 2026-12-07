export const metadata = { title: 'Privacy notice · Sets Ladder' };

export default function Privacy() {
  return (
    <div className="stack">
      <h1>Privacy notice</h1>
      <p className="mute">Pilot version, December 2026. Written to follow India’s Digital Personal Data Protection Act, 2023. To be reviewed before a public launch.</p>
      <h2>What we collect</h2>
      <ul>
        <li>The student’s name, mobile number, class, board, city, target exam, exam date and study hours.</li>
        <li>For students under 18: the parent’s or guardian’s name and mobile number, and the time they agreed.</li>
        <li>Answers to questions, how sure the student was, time taken, test scores, study time, and ratings or problem reports the student sends.</li>
      </ul>
      <h2>Why</h2>
      <p>Only to run the learning service: find the student’s level, build and adjust the study plan, show progress, and prepare progress reports for the parent. During the pilot, the team also uses the data, without names, to check that the questions and the plan work well.</p>
      <h2>Who sees it</h2>
      <ul>
        <li>The student sees their own results.</li>
        <li>The parent receives a progress report only when the student shares it from the app.</li>
        <li>The small pilot team can see results to support students and fix questions.</li>
        <li>We do not sell data, show ads, or use the data to track or profile children for advertising.</li>
      </ul>
      <h2>Children</h2>
      <p>Students under 18 can use the app only with a parent’s or guardian’s agreement. A parent can ask us at any time to see, correct or delete their child’s data, or to stop using it.</p>
      <h2>How long we keep it</h2>
      <p>For the length of the pilot, and up to 6 months after it ends, unless the student keeps using the service. After that we delete it or remove anything that identifies the student.</p>
      <h2>Security</h2>
      <p>Login uses one-time codes; we store only a scrambled form of each code. Data is kept in a managed database with encrypted connections, and only the team can reach it.</p>
      <h2>Your rights and contact</h2>
      <p>You can ask to see, correct or delete your data, or withdraw consent, by contacting the pilot team at the number in your invitation message. We reply within 7 days.</p>
    </div>
  );
}
