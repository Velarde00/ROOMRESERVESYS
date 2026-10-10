import "./userHistory.css";
import NavBar from "../components/navbar";
import SideBar from "../components/sidebar";

function UserHistory(){
    return(
        <div className="history-layout">
            <div className="history-sidebar-container">
                <SideBar/>
            </div>
            <div className="history-navbar-container">
                <NavBar/>
                <div className="history-main-content">
                    <h1>this is history</h1>
                </div>
            </div>
        </div>
    );
}

export default UserHistory;