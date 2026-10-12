import { useDemoData } from "../context/useDemoData";
import "./workflow.css";

function PageHeader({ eyebrow, title, description, action }) {
    return (
        <header className="workflow-heading">
            <div>
                <p className="workflow-eyebrow">{eyebrow}</p>
                <h1>{title}</h1>
                <p className="workflow-description">{description}</p>
            </div>
            {action && <div className="workflow-heading-action">{action}</div>}
        </header>
    );
}

function DemoNotice() {
    const { resetData } = useDemoData();

    function handleReset() {
        if (window.confirm("Reset this browser's demo rooms and reservations?")) {
            resetData();
        }
    }

    return (
        <aside className="demo-notice">
            <span className="demo-notice-mark" aria-hidden="true" />
            <p><strong>Demo workspace</strong> Changes are saved in this browser.</p>
            <button type="button" onClick={handleReset}>Reset demo data</button>
        </aside>
    );
}

function WorkflowPage({ eyebrow, title, description, action, children }) {
    return (
        <main className="workflow-page">
            <PageHeader eyebrow={eyebrow} title={title} description={description} action={action} />
            <DemoNotice />
            {children}
        </main>
    );
}

function StatusBadge({ status }) {
    return <span className={`status-badge status-${status.toLowerCase()}`}>{status}</span>;
}

function EmptyState({ title, children, action }) {
    return (
        <div className="workflow-empty-state">
            <div className="empty-state-rule" />
            <h3>{title}</h3>
            <p>{children}</p>
            {action && <div className="empty-state-action">{action}</div>}
        </div>
    );
}

export { DemoNotice, EmptyState, PageHeader, StatusBadge, WorkflowPage };
