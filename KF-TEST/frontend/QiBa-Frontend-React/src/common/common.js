import getUserDataFromLocalStorage from "../components/LocalStorage/localStorageService";

export default function   getNameInitials(){
const data=getUserDataFromLocalStorage()
const {userFname, userLname}=data
const initials = `${userFname?.charAt(0) || ''}${userLname?.charAt(0) || ''}`.toUpperCase();
return initials;

}