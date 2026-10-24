export default function AuthHero() {
  return (
    <section className="auth-hero">
      <div className="auth-brand">
        <div className="auth-brand-badge">R</div>
        <span className="auth-brand-name">Roomly</span>
      </div>

      <div className="auth-hero-content">
        <h1 className="auth-hero-title">
          Every room, every<br />
          hour, <span className="auth-highlight">no double<br />bookings.</span>
        </h1>

        <div className="auth-steps">
          <div className="auth-step">
            <span className="step-num">1</span>
            <span className="step-text">Find a room</span>
          </div>
          <div className="auth-step">
            <span className="step-num">2</span>
            <span className="step-text">Pick date &amp; time</span>
          </div>
          <div className="auth-step">
            <span className="step-num">3</span>
            <span className="step-text">Check availability</span>
          </div>
          <div className="auth-step">
            <span className="step-num">4</span>
            <span className="step-text">Submit — admin approves</span>
          </div>
        </div>
      </div>

      <p className="auth-hero-footer">School Room Reservation &amp; Management System</p>
    </section>
  );
}
