const eggBtn = document.getElementById('easter-egg');
const audio = document.getElementById('egg-audio');
const leftImg = document.querySelector('.left .gif');

let hue = 0;
let interval;

eggBtn.addEventListener('click', () => {
    //play the chinese club banger
    audio.play();

    //change image/gif
    leftImg.src = 'assets/march.gif';

    if (!interval) {
        interval = setInterval(() => {
            const color = `hsl(${hue}, 100%, 50%)`;
            document.documentElement.style.setProperty('--accent', color);
            hue = (hue + 1) % 360;
        }, 25);
    }
});