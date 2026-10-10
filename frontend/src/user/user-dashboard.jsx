import "./userDashboard.css";
import NavBar from "../components/navbar";
import SideBar from "../components/sidebar";

function UserDashboard(){
    return(
        <div className="dash-layout">
            <div className="dash-navbar-container">
                <NavBar/>
            </div>
            <div className="dash-content-wrapper">
                <div className="dash-sidebar-container">
                    <SideBar/>
                </div>
                <div className="dash-main-content">
                    <h1>this is dashboard</h1>
                </div>
            </div>
        </div>
    );
}

export default UserDashboard;