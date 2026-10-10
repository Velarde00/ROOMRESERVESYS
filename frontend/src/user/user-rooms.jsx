import "./userRoom.css";
import NavBar from "../components/navbar";
import SideBar from "../components/sidebar";

function UserRoom(){
    return(
        <div className="room-layout">
            <div className="room-navbar-container">
                <NavBar/>
            </div>
            <div className="room-content-wrapper">
                <div className="room-sidebar-container">
                    <SideBar/>
                </div>
                <div className="room-main-content">
                    <h1>This is room</h1>
                </div>
            </div>
        </div>
    );
}

export default UserRoom;