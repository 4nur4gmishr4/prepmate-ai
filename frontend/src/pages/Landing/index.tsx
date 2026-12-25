import { Link } from 'react-router-dom';
import { useAuthStore } from '../../store/authStore';
import { Icon } from '../../components/common/Workbench';
export default function LandingPage() {
  const signedIn = useAuthStore((s) => s.isAuthenticated);
  const start = signedIn ? '/interview/setup' : '/signup';
  return (
    <main id="main-content">
      <section className="hero">
        <div>
          <div className="eyebrow">An interview practice workspace</div>
          <h1>
            Get better at <em>showing</em> what you know.
          </h1>
          <p>
            Practice role-specific questions, improve your answers and review your resume before the
            real interview. One round at a time.
          </p>
          <div className="row">
            <Link to={start} className="button">
              Start practicing <Icon name="arrow" />
            </Link>
            <a className="button secondary" href="#how-it-works">
              Explore the process
            </a>
          </div>
          <small className="hero-meta">YOUR PACE / YOUR ROLE / YOUR NEXT ROUND</small>
        </div>
        <div className="practice-preview" aria-label="Illustrative interview question preview">
          <div className="preview-top">
            <span>ROUNDCRAFT / PRACTICE ROOM</span>
            <span>EXAMPLE</span>
          </div>
          <div className="preview-body">
            <div className="preview-kicker">01 / BEHAVIORAL</div>
            <h2>Tell me about a project where you had to make a difficult technical decision.</h2>
            <p>
              Consider your context, what alternatives were available, and why your decision
              mattered.
            </p>
            <div className="preview-paper">Situation, decision, outcome…</div>
            <div className="row between" style={{ marginTop: 15 }}>
              <span className="eyebrow">
                <Icon name="clock" size={13} /> Suggested time: 3 min
              </span>
              <span className="tag">Sample prompt</span>
            </div>
          </div>
          <div className="sample-footer">
            <span>Illustration, not a live session</span>
            <span>01 / 05</span>
          </div>
        </div>
      </section>
      <section className="hero-steps" id="how-it-works">
        <article className="hero-step">
          <div className="eyebrow">01 / PREPARE</div>
          <h2>Know your focus.</h2>
          <p>
            Choose a role, company, interview style and difficulty. Review the skills extracted from
            your resume.
          </p>
        </article>
        <article className="hero-step">
          <div className="eyebrow">02 / PRACTICE</div>
          <h2>Work through the round.</h2>
          <p>
            Type an answer or use speech recognition where supported. Each response receives
            feedback to help you improve.
          </p>
        </article>
        <article className="hero-step">
          <div className="eyebrow">03 / REFLECT</div>
          <h2>Learn what to change.</h2>
          <p>
            See session reports, track your scores over time and compare your resume with a job
            description.
          </p>
        </article>
      </section>
      <section className="landing-section">
        <div className="eyebrow">Practice tools</div>
        <h2>Everything has a purpose.</h2>
        <div className="equal-grid">
          <div className="panel">
            <div className="row">
              <Icon name="document" size={24} />
              <h3>Resume review</h3>
            </div>
            <p style={{ marginTop: 12 }}>
              Extract skills and get suggestions for clearer, more relevant experience. Reviews are
              model-generated, not hiring decisions.
            </p>
          </div>
          <div className="panel">
            <div className="row">
              <Icon name="briefcase" size={24} />
              <h3>Company preparation</h3>
            </div>
            <p style={{ marginTop: 12 }}>
              Generate a practice brief around a target company. Use it as a starting point and
              verify company-specific information independently.
            </p>
          </div>
          <div className="panel">
            <div className="row">
              <Icon name="chart" size={24} />
              <h3>Progress history</h3>
            </div>
            <p style={{ marginTop: 12 }}>
              Compare completed sessions and revisit the feedback that matters to you.
            </p>
          </div>
          <div className="panel">
            <div className="row">
              <Icon name="volume" size={24} />
              <h3>Optional voice tools</h3>
            </div>
            <p style={{ marginTop: 12 }}>
              Read interview questions aloud and dictate answers with your browser's speech features
              when available.
            </p>
          </div>
        </div>
      </section>
      <section className="landing-cta">
        <div>
          <h2>Build the next round into your routine.</h2>
          <p>A deliberate practice session is more useful than another hour of guessing.</p>
        </div>
        <Link to={start} className="button">
          Open Roundcraft <Icon name="arrow" />
        </Link>
      </section>
    </main>
  );
}
