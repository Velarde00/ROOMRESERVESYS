import "./userReservation.css";
import NavBar from "../components/navbar";
import SideBar from "../components/sidebar";

function UserReservation(){
    return(
        <div className="reserve-layout">
            <div className="reserve-sidebar-container">
                <SideBar/>
            </div>
            <div className="reserve-navbar-container">
                <NavBar/>
                <div className="reserve-main-content">
                    <h1>this is myReservation</h1>
                </div>
            </div>
        </div>
    );
}

export default UserReservation;