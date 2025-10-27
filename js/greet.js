const userName = 'wooksi'; // User's name

function updateClockAndGreeting() {
    const greetingElement = document.getElementById('greeting');
    const clockElement = document.getElementById('clock');
    
    const now = new Date();
    const { hours, minutes } = getTime(now);
    const formattedTime = formatTime(hours, minutes);
    
    const { greeting, emoji } = getGreetingAndEmoji(hours);
    
    greetingElement.textContent = `${greeting}, ${userName}! ${emoji}`;
    clockElement.textContent = `It is currently ${formattedTime}.`;  
}

function getTime(date) {
    const hours = date.getHours();
    const minutes = date.getMinutes();
    return { hours, minutes };
}

function formatTime(hours, minutes) {
    const period = hours >= 12 ? 'PM' : 'AM';
    const twelveHour = hours % 12 || 12;
    const formattedMinutes = minutes < 10 ? `0${minutes}` : minutes;
    return `${twelveHour}:${formattedMinutes} ${period}`;
}

function getGreetingAndEmoji(hours) {
    // Define time ranges for day periods
    if (hours >= 0 && hours < 5) {
        return { greeting: 'Good night', emoji: '🌃' }; // 12AM–5AM
    } else if (hours < 12) {
        return { greeting: 'Good morning', emoji: '🌅' }; // 5AM–12PM
    } else if (hours < 18) {
        return { greeting: 'Good afternoon', emoji: '☀️' }; // 12PM–6PM
    } else if (hours < 22) {
        return { greeting: 'Good evening', emoji: '🌇' }; // 6PM–10PM
    } else {
        return { greeting: 'Good night', emoji: '🌙' }; // 10PM–12AM
    }
}

setInterval(updateClockAndGreeting, 60000);
updateClockAndGreeting();
