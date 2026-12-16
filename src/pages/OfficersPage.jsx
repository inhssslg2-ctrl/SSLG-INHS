import OfficerGrid from '../components/OfficerGrid';

export default function OfficersPage() {
  return (
    <main className="officers-page">
      <div className="section-header">
        <span className="section-tag">INHS SSLG</span>
        <h2>Our Student Leaders</h2>
        <p>Meet the officers serving the Iloilo National High School learner community.</p>
      </div>
      <OfficerGrid showBio={true} />
    </main>
  );
}
