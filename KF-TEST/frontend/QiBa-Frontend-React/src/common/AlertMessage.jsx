
import React from 'react';
import ReactDOM from 'react-dom/client';

// ✅ Alert Component
const AlertMessage = ({ message, type = 'error', onClose }) => {
   const styles = {
    position: 'fixed',
    top: '10px',
    left: '50%',
    transform: "translateX(-50%)",
    padding: '10px',
    backgroundColor: '#fff',
    color: '#fff',
    borderRadius: '4px',
    zIndex: 9999,
    width: '300px',
    color: '#0A0F1F',
    boxShadow: '0px 2px 4px 0px #00000040'
  };
  const close = {
    float: 'right',
    cursor: 'pointer'
  }
  const alertIcon = {
    display: 'inline-block',
    backgroundColor: type === 'error' ? '#d9534f' : '#5cb85c',
    width: '10px',
    height: '10px',
    borderRadius: '50%',
    marginRight: '8px'
  }
  
  return <div style={styles}><span style={alertIcon}></span>{message}
          {/* <div style={close} onClick={onClose}>&#10006;</div> */}
         </div>;
};

// ✅ Global Render Function
export const showAlert = (message, type = 'error', duration = 5000) => {
  const alertContainer = document.createElement('div');
  document.body.appendChild(alertContainer);

  const root = ReactDOM.createRoot(alertContainer);
  root.render(<AlertMessage message={message} type={type} />);



  setTimeout(() => {
    root.unmount();
    document.body.removeChild(alertContainer);
  }, duration);
};

export default AlertMessage;
