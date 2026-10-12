import AdminSidebar from "../components/adminSidebar";
import "./admin.css";

function AdminDashboard(){
    return(
        <div className="main-admin-layout">
            <AdminSidebar/>
            <div className="admin-main-content"></div>
        </div>
    );
}

export default AdminDashboard;