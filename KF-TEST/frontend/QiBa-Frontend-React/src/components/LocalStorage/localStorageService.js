export default function getUserDataFromLocalStorage() {
    const authToken = localStorage.getItem("rememberMe") === "true" ? localStorage.getItem('authToken') : sessionStorage.getItem('authToken');
    const userFname = localStorage.getItem('userFName');
    const userLname = localStorage.getItem('userLName');
    const rememberMe = localStorage.getItem('rememberMe');
    const emailId = localStorage.getItem('emailId');
    const userId = localStorage.getItem("userId");

    return {
        authToken,
        userFname,
        userLname,
        rememberMe,
        emailId,
        userId
    };
}



