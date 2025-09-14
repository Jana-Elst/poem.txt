/* ------------------------------ Variables ------------------------------ */
//--- DOM selectors ---//
const $url = document.getElementById('url');
const $poem = document.querySelector('.poem');

//pointers
const $pointer = document.querySelector('.pointer');
const $pointerWord = document.querySelector('.pointer__word');

//--- connection desktop and mobile ---//
let socket;
let peer;

//--- local variables ---//
//gyroscope calibration
let startX = 0;
let startZ = 0;
let startZRecalculate = 0;
let gyroX;
let gyroZ;
let calibration = false;
let calibrationTimeoutId;
let pointerTimeoutId;

let deletedWords = [];

//position pointer
let positionX = 0;
let positionY = 0;

let currentWord = "";

//--- animation functions ---//
const easingFunction = gsap.parseEase('power1.inOut');
const minFontSize = 1;
const maxFontSize = 5;
const difFontSize = maxFontSize - minFontSize;

//--- states ---//
const STATE_start = "start";
const STATE_calibration = "calibration";
const STATE_calibrationProgress = "calibrationProgress"
const STATE_play = "play";

const ALL_STATES = [
    STATE_start,
    STATE_calibration,
    STATE_calibrationProgress,
    STATE_play
];

//--- setup ---//
let state = STATE_start;

/* ------------------------------ STATE ------------------------------ */
// show correct state
const setState = (value) => {
    console.log('setState', value);
    const stateChanged = state !== value;
    state = value;
    document.documentElement.classList.remove(...ALL_STATES);
    document.documentElement.classList.add(state);

    //what should happen in different states?
    if (stateChanged) {
        clearInterval(calibrationTimeoutId);
        clearInterval(pointerTimeoutId)
        if (state === STATE_start) { }

        if (state === STATE_calibration) {
            handleCalibration();
            removeInput();
        }

        if (state === STATE_play) {
            calibrationTimeoutId = setInterval(() => {
                pointerUpdate();
            }, 1);
        }
    }
};

/* ------------------------------ SETUP ------------------------------ */
const servers = {
    iceServers: [{
        urls: `stun:stun.l.google.com:19302`
    }]
};

const initSocket = () => {
    socket = io.connect('/');
    socket.on('connect', () => {
        console.log(`Connected: ${socket.id}`);
        createQr();
    });

    socket.on('client-disconnect', (client) => {
        console.log(disconnect);
        if (peer && peer.data.id === client.id) {
            peer.destroy();

            setState(STATE_start);
        }
    });

    socket.on('signal', async (myId, signal, peerId) => {
        console.log(`Received signal from ${peerId}`);
        if (peer) {
            peer.signal(signal);
        } else if (signal.type === 'offer') {
            createPeer(false, peerId);
            peer.signal(signal);

            setState(STATE_calibration);
        }

    });
};

const createPeer = (initiator, peerId) => {
    peer = new SimplePeer({ initiator });
    peer.data = {
        id: peerId
    };

    peer.on('signal', data => {
        socket.emit('signal', peerId, data);
    });

    peer.on(`close`, () => {
        console.log('Peer closed');
        peer.destroy();
        peer = null;

        setState(STATE_start);
    });

    peer.on(`error`, () => {
        console.log('Peer error');
    });

    peer.on('data', dataString => {
        try {
            const data = JSON.parse(dataString);

            //get data gyroscoop
            if (data.type === 'gyroscoop') {
                const gyroscoop = data.value;
                gyroX = gyroscoop.orientation_x;
                gyroZ = gyroscoop.orientation_z;
            }

            //get data word
            if (data.type === 'word') {
                if (data.value) {
                    $pointerWord.textContent = data.value;
                    // $pointerWord.style.color = 'black';
                } else {
                    $pointerWord.style.color = 'gray';
                    $pointerWord.textContent = 'Typ een woord en schiet het af.';
                }
            }

            //change style
            if (data.type === 'bold') {
                $pointerWord.style.fontWeight = data.value;
            }

            if (data.type === 'italic') {
                $pointerWord.style.fontStyle = data.value;
            }

            if (data.type === 'underline') {
                $pointerWord.style.textDecoration = data.value;
            }

            if (data.type === 'transform') {
                $pointerWord.style.transform = data.value;
            }

            if (data.type === 'font') {
                $pointerWord.style.fontFamily = data.value;
            }

            if (data.type === 'relFontSize') {
                $pointerWord.style.fontSize = `${(maxFontSize - minFontSize) * data.value + minFontSize}rem`;
            }

            //shoot word
            if (data.type === 'wordSend') {
                const wordData = data.value;
                displayWord(wordData);
                $pointerWord.style.fontSize = `${minFontSize}rem`;
                deletedWords = [];
            }

            if (data.type === 'state') {
                if (data.value === 'calibration') {
                    setState(STATE_calibration);
                }
            }

            if (data.type === 'action') {
                if (data.value === 'delete') {
                    $poem.innerHTML = "";
                    deletedWords = []
                }

                else if (data.value === 'download') {
                    html2canvas(document.querySelector(".poem"), { useCORS: true }).then(image => {
                        //apperently can je niet gewoon een canvas of img element doorsturen, je moet dat omzetten naar een string met alle data --> DataUrl)
                        const imageData = image.toDataURL();

                        const data = {
                            type: 'screenshot',
                            value: `${imageData}`
                        }
                        peer.send(JSON.stringify(data));

                    });

                    $poem.innerHTML = "";
                    deletedWords = [];
                }
            }

            if (data.type === 'undoRedo') {
                if (data.value === 'undo') {
                    console.log('verwijder laatste woord');
                    const lastWord = $poem.lastElementChild;
                    deletedWords.push(lastWord.cloneNode(true));
                    $poem.removeChild(lastWord);
                }

                else if (data.value === 'redo') {
                    $poem.appendChild(deletedWords[deletedWords.length - 1]);
                    deletedWords.pop();
                }
            }
        } catch (e) {
            console.error(e);
        }
    });
};

const removeInput = () => {
    $pointerWord.textContent = 'Typ een woord en schiet het af.'
    $pointerWord.removeAttribute('style');
}

/* ------------------------------ Create QR code ------------------------------ */
//QR code created in initSocket(), after socket connection established
const createQr = () => {
    //qr-code
    //STEP1: create link
    const url = `${new URL(`/remote.html?id=${socket.id}`, window.location)}`;
    // $url.textContent = url;
    $url.setAttribute('href', url);

    //STEP1: generate qr-code
    const typeNumber = 4;
    const errorCorrectionLevel = 'L';
    const qr = qrcode(typeNumber, errorCorrectionLevel);
    qr.addData(url);
    qr.make();
    document.getElementById('qr').innerHTML = qr.createImgTag(4);
}

/* ------------------------------ CALIBRATION ------------------------------ */
const handleCalibration = () => {
    //make the calibration a little bit more secure
    const tolerance = 2; //allowed to move a little bit
    const totalChecks = 2;
    let checkCount = 0;

    //clear all calibration values
    startX = 0;
    startZ = 0;
    startZRecalculate = 0;
    calibration = false;

    calibrationTimeoutId = setInterval(() => {
        console.log('aan het kalibreren');
        console.log('startX:', startX, 'gyroX', Math.round(gyroX), 'startZ:', startZ, 'gyroZ', Math.round(gyroZ));

        if (Math.abs(startX - Math.round(gyroX)) < tolerance && Math.abs(startZ - Math.round(gyroZ)) < tolerance) {
            checkCount++;
            if (checkCount >= totalChecks) {
                console.log('Ik ben gekalibreerd');
                clearInterval(calibrationTimeoutId);

                calibration = true;
                setState(STATE_play);

                const data = {
                    type: 'calibration',
                    value: `${calibration}`
                }
                peer.send(JSON.stringify(data));
            };

        } else {
            checkCount = 0;
        }

        startX = Math.round(gyroX);
        startZ = Math.round(gyroZ);

        if (startZ > 180) {
            startZRecalculate = 360 - startZ;
        } else {
            startZRecalculate = startZ;
        };
    }, 1000);
}

/* ------------------------------ PLAY ------------------------------ */
//update pointer
const pointerUpdate = () => {
    calibratePointer();
    requestAnimationFrame(() => {
        $pointer.style.top = `${positionY}px`;
        $pointer.style.left = `${positionX}px`;
    });
}

const calibratePointer = () => {
    let calibrateZ;

    if (startZ <= 180) {
        calibrateZ = ((gyroZ - startZ + 180) % 360) - 180;
    } else if (startZ > 180) {
        const startZBis = 360 - startZ;
        const gyroZBis = 360 - gyroZ;
        calibrateZ = -(((gyroZBis - startZBis + 180) % 360) - 180);
    }

    const calibrateX = ((gyroX - startX + 180) % 360) - 180;

    //remap gyroscoop to screen
    const valueX = mapRange(calibrateZ, 60, -60, 0, 1);
    const valueY = mapRange(calibrateX, 60, -60, 0, 1);


    // zorgen dat value tussen 0 & 1 blijft
    const clamp = (value, min, max) => Math.max(min, Math.min(max, value));

    //position pointer
    positionX = clamp(easingFunction(valueX), 0, 1) * innerWidth;
    positionY = clamp(easingFunction(valueY), 0, 1) * innerHeight;

    // positionX = valueX * innerWidth;
    // positionY = valueY * innerHeight;
}

const mapRange = (value, inMin, inMax, outMin, outMax) => {
    // return low2 + (high2 - low2) * (value - low1) / (high1 - low1);
    return (value - inMin) / (inMax - inMin) * (outMax - outMin) + outMin;
}

//display word
const displayWord = (wordData) => {
    console.log(wordData.transform);
    const currentX = positionX;
    const currentY = positionY;

    const $word = document.createElement('p');
    $word.classList.add('poem__word');
    $word.textContent = wordData.word;

    $word.style.fontWeight = wordData.bold;
    $word.style.fontStyle = wordData.italic;
    $word.style.textDecoration = wordData.underline;
    $word.style.fontFamily = wordData.font;
    // $word.style.transform = `${wordData.transform}`;
    $word.style.fontSize = `${(maxFontSize - minFontSize) * wordData.relFontSize + minFontSize}rem`;


    $word.style.position = 'absolute';
    $word.style.top = `${currentY}px`;
    $word.style.left = `${currentX}px`;

    $poem.appendChild($word);

    //reset values
    removeInput();

    let rotationNumbers = wordData.rotationNumbers;
    if (wordData.rotationNumbers) {
        if (wordData.flipHorizontal * wordData.flipVertical === -1) {
            rotationNumbers = -rotationNumbers
        }
    }

    gsap.set($word, {
        color: 'gray',
        scaleX: wordData.flipHorizontal,
        scaleY: wordData.flipVertical,
        rotation: rotationNumbers
    })

    console.log(wordData.rotation);
    console.log(wordData.rotationNumbers);

    const shootWordTl = gsap.timeline({
    });

    shootWordTl
        .to($word, {
            color: "black",
            // rotation: wordData.rotationNumbers,
            scaleX: wordData.flipHorizontal * 0.5,
            scaleY: wordData.flipVertical * 0.5,
            ease: "power2.in",
            duration: 0.1, // Quick shrink
        })
        .to($word, {
            // rotation: wordData.rotationNumbers,
            scaleX: wordData.flipHorizontal * 1.2,
            scaleY: wordData.flipVertical * 1.2,
            duration: 0.15,
            ease: "power2.out",
            onStart: createParticles($word)
        })
        .to($word, {
            // rotation: wordData.rotationNumbers,
            scaleX: wordData.flipHorizontal * 1,
            scaleY: wordData.flipVertical * 1,
            duration: 0.1,
            ease: "power2.out"
        });
}

// Function to create particle sprinkles
const createParticles = ($word) => {
    for (let i = 0; i < 20; i++) {
        let particle = document.createElement("div");
        particle.classList.add("particle");
        document.body.appendChild(particle);

        // Random position and motion
        gsap.set(particle, {
            position: "absolute",
            left: `${$word.offsetLeft + $word.offsetWidth / 2}px`,
            top: `${$word.offsetTop + $word.offsetHeight / 2}px`,
            width: "15px",
            height: "15px",
            backgroundColor: "black",
            borderRadius: "50%",
        });

        gsap.to(particle, {
            x: gsap.utils.random(-100, 100),
            y: gsap.utils.random(-100, 100),
            scale: 0,
            duration: 0.5,
            ease: "power2.out",
            onComplete: () => particle.remove()
        });
    }
}

/* ------------------------------ INIT ------------------------------ */
const init = async () => {
    initSocket();
    setState(state);
};

init();