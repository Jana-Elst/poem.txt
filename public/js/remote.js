//------------------------------ VARIABLES ------------------------------//
//buttons
const $buttonGyroScoop = document.querySelector('.calibration__button');
const $buttonCrazy = document.querySelector('.button--crazy');
const $buttonSave = document.querySelector('.button--save');
const $buttonBack = document.querySelectorAll('.button--back');
const $buttonGenerate = document.querySelector('.button--generate');
const $buttonCalibrate = document.querySelector('.button--calibration');
const $buttonDelete = document.querySelector('.nav-bottom__delete');
const $buttonDeleteDelete = document.querySelector('.delete__button--delete');
const $buttonDeleteCancel = document.querySelector('.delete__button--cancel');
const $buttonDownload = document.querySelector('.nav-bottom__save');
const $buttonDownloadDownload = document.querySelector('.download__button--download');
const $buttonDownloadCancel = document.querySelector('.download__button--cancel');
const $buttonUndo = document.querySelector('.button--undo');
const $buttonRedo = document.querySelector('.button--redo');


//input
const $wordForm = document.querySelector('.word-form');
const $playForm = document.querySelector('.playForm');

const $wordInput = document.querySelector('.word-input')
const $styleInput = document.querySelectorAll('input[name="style"]');
const $fontInput = document.querySelectorAll('input[name="font"]');
const $flipInput = document.querySelectorAll('input[name="flip"]');

//containers
const $navBottom = document.querySelector('.nav-bottom');
const $playDelete = document.querySelector('.play__delete');
const $playDownload = document.querySelector('.play__download');


//other
const $swipeImgWordRelease = document.querySelector('.swipe--word .swipe__img');
const $swipeImgWordRotate = document.querySelector('.rotate--word .swipe__img');

//var data
let socket;
let peer;
let targetSocketId;

//const data
const apiRandomWord = 'https://random-words-api.vercel.app/word/dutch';

//data woord
let wordData = {
    word: "",
    bold: false,
    italic: false,
    underline: false,
    flipHorizontal: 1,
    flipVertical: 1,
    font: "",
    relFontSize: 1,
    rotation: "",
    transform: ""
}

let totWordsShoot = 0;
let totTimesRedo = 0;

// let dragInput;
const maxDist = window.innerHeight - window.innerHeight / 4 - $wordInput.offsetHeight;

//--- states ---//
const STATE_kalibration = "kalibration";
const STATE_kalibrationProgress = "kalibrationProgress";
const STATE_play = "play";
const STATE_playInput = "playInput";
const STATE_playCrazy = "playCrazy";

const ALL_STATES = [
    STATE_kalibration,
    STATE_kalibrationProgress,
    STATE_play,
    STATE_playInput,
    STATE_playCrazy
];

//--- setup ---//
let state = STATE_kalibration;

/* ------------------------------------------------------------------------*/
// show correct state
const setState = (value) => {
    console.log('setState', value);
    state = value;
    document.documentElement.classList.remove(...ALL_STATES);
    document.documentElement.classList.add(state);

    // if (stateChanged) {
    if (state === STATE_play) {
        dragInput[0].enable();
        rotateInput[0].disable();
    }

    if (state === STATE_playInput) {
        dragInput[0].disable();
        rotateInput[0].disable();
    }

    if (state === STATE_playCrazy) {
        dragInput[0].disable();
        rotateInput[0].enable();
    }
};

const prevState = () => {
    const id = ALL_STATES.indexOf(state);
    const prevState = ALL_STATES[id - 1];
    return prevState;
}
//------------------------------ SETUP ------------------------------//
const servers = {
    iceServers: [{
        urls: 'stun:stun.l.google.com:19302'
    }]
};

const initSocket = () => {
    socket = io.connect(`/`);
    socket.on(`connect`, () => {
        console.log(`Connected: ${socket.id}`);
        createPeer(true, targetSocketId);
    });

    socket.on('client-disconnect', (client) => {
        if (peer && peer.data.id === client.id) {
            peer.destroy();
        }
    });

    socket.on('signal', async (myId, signal, peerId) => {
        console.log(`Received signal from ${peerId}`);
        console.log(signal);
        if (peer) {
            peer.signal(signal);
        } else if (signal.type === 'offer') {
            createPeer(false, peerId);
            peer.signal(signal);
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
    });

    peer.on('connect', () => {
        peer.send(JSON.stringify({
            type: 'hello'
        }));
    });

    peer.on(`error`, () => {
        console.log('Peer error');
    })

    //get information from desktop
    peer.on('data', dataString => {
        try {
            const data = JSON.parse(dataString);

            if (data.type === 'calibration') {
                const calibration = data.value;
                if (calibration) {
                    setState(STATE_play);
                } else {
                    setState(STATE_calibration);
                }
            }

            if (data.type === 'screenshot') {
                const imageUrl = data.value;

                //fake click on urlLink
                const link = document.createElement('a');
                link.href = imageUrl;
                link.download = 'poem.png';
                document.body.appendChild(link);
                link.click();
                document.body.removeChild(link);
            }

        } catch (e) {
            console.error(e);
        }
    });
}

//------------------------------ GET URL ------------------------------//
const getUrlParameter = name => {
    name = name.replace(/[\[]/, '\\[').replace(/[\]]/, '\\]');
    const regex = new RegExp('[\\?&]' + name + '=([^&#]*)');
    const results = regex.exec(location.search);
    return results === null ? false : decodeURIComponent(results[1].replace(/\+/g, ' '));
};

//------------------------------ GYROSCOOP ------------------------------//
const handleGyro = (event) => {
    const { alpha, beta, gamma } = event;
    sendData('gyroscoop', {
        orientation_x: beta,
        orientation_y: gamma,
        orientation_z: alpha
    });
};

const handleStartGyro = () => {
    if (typeof DeviceOrientationEvent.requestPermission === 'function') {
        DeviceOrientationEvent.requestPermission()
            .then(permissionState => {
                if (permissionState === 'granted') {
                    window.addEventListener('deviceorientation', handleGyro);
                }
            })
            .catch(console.error);
    } else {
        window.addEventListener('deviceorientation', handleGyro);
    }

    setState(STATE_kalibrationProgress);
};

//------------------------------ PLAY ------------------------------//
//---- shoot word ---//
const dragInput = Draggable.create($wordForm, {
    type: "y",
    // bounds: { top: window.innerHeight / 4, left: 0, width: window.innerWidth, height: window.innerHeight - window.innerHeight / 4 },
    dragClickables: true,
    dragResistance: 0.2, //weerstand tijdens het draggen
    edgeResistance: 0.9, //weerstand als het bounds verlaat
    minimumMovement: 6, //hoeveel px het moet bewegen voordat het element echt begint met draggen

    onClick: () => handleWordFocus(),
    onDrag: (event) => handleWordDrag(event),
    onDragEnd: (event) => releaseWord(event)
});

const handleWordFocus = () => {
    $wordInput.focus();

    if (state === STATE_play) {
        setState(STATE_playInput);
    }
};

const handleWordDrag = (event) => {
    //blur input
    $wordInput.blur(); // Remove focus when dragging starts

    //get relative size
    const dist = event.touches ? event.touches[0].clientY : event.clientY;

    const relativeSize = dist / maxDist;
    wordData.relFontSize = relativeSize;
    sendData('relFontSize', relativeSize);

    //remove nav-bottom & button
    gsap.to($buttonGenerate, {
        y: 10,
        scale: 0.9,
        opacity: 0,
        duration: 0.2
    })

    gsap.to($navBottom, {
        y: $navBottom.offsetHeight / 2,
        scale: 0.9,
        opacity: 0,
        duration: 0.3
    });
}

const releaseWord = (event) => {
    $swipeImgWordRelease.classList.add('hidden');
    // const duration = (event.offsetY / maxDist) * 2;
    gsap.to($wordForm, {
        y: 0,
        duration: 1.1,
        ease: "elastic.out(1,0.5)",
        onStart: () => {
            gsap.delayedCall(0.2, sendData, ['wordSend', wordData]);
            // sendData('wordSend', wordData);
        },
        onComplete: () => {
            //reset values
            wordData = {
                word: "",
                bold: false,
                italic: false,
                underline: false,
                flipHorizontal: 1,
                flipVertical: 1,
                font: "",
                relFontSize: 1,
                rotation: "",
                transform: ""
            }


            $wordInput.value = "";
            $wordInput.removeAttribute('style');

            resetPlayForm();

            totWordsShoot++;
            totTimesRedo = 0;
            ChangeStates();
        }
    });

    gsap.to($buttonGenerate, {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.2,
        delay: 0.25

    })

    gsap.to($navBottom, {
        y: 0,
        scale: 1,
        opacity: 1,
        duration: 0.3,
        delay: 0.2
    });
}

const resetPlayForm = () => {
    $wordInput.value = "";
    $wordInput.removeAttribute('style');
    $styleInput.forEach(input => {
        input.checked = false;
    });
    $fontInput.forEach(input => {
        input.checked = false;
    });
    document.getElementById('sans-serif').checked = true;
    $flipInput.forEach(input => {
        input.checked = false;
    });
}

//---- rotate word ---//
const rotateInput = Draggable.create($wordInput, {
    type: "rotation",
    // bounds: { top: window.innerHeight / 4, left: 0, width: window.innerWidth, height: window.innerHeight - window.innerHeight / 4 },
    dragClickables: true,
    dragResistance: 0.2, //weerstand tijdens het draggen
    edgeResistance: 0.9, //weerstand als het bounds verlaat
    // minimumMovement: 6, //hoeveel px het moet bewegen voordat het element echt begint met draggen

    onClick: () => handleWordFocus(),
    onDrag: (event) => handleWordRotate(event),
});

const handleWordRotate = (event) => {
    const transform = $wordInput.style.transform || $wordInput.style.webkitTransform;
    //haal rotaion value uit transform style
    const rotation = transform.match(/rotate\((-?\d+\.?\d*)deg\)/);

    if (rotation) {
        console.log("Rotation from Style:", rotation[0]);
        wordData.rotation = rotation[0];
        wordData.rotationNumbers = rotation[1];
        changeTransform();
    }

    $wordInput.blur(); // Remove focus when dragging starts
}

const changeTransform = () => {
    const transformation = `scaleX(${wordData.flipHorizontal}) scaleY(${wordData.flipVertical}) ${wordData.rotation}`
    console.log(transformation);
    wordData.transform = transformation;
    console.log(wordData.transform);
    $wordInput.style.transform = transformation;
    sendData('transform', wordData.transform);
}

//------------------------------ HANDLE INPUTS AND SEND IT ------------------------------//
const handleWordInput = (event) => {
    wordData.word = $wordInput.value;
    sendData('word', wordData.word);

    if ($wordInput.value) {
        $buttonCrazy.style.opacity = '1';
        $buttonCrazy.addEventListener('click', () => setState(STATE_playCrazy));
    } else {
        $buttonCrazy.style.opacity = '0.5';
        $buttonCrazy.removeEventListener('click', () => setState(STATE_playCrazy));
    }

    if ($wordInput.value && totWordsShoot <= 0) {
        console.log('ik toon de animatie');
        $swipeImgWordRelease.classList.remove('hidden');
    } else {
        console.log('ik verberg de animatie')
        $swipeImgWordRelease.classList.add('hidden');
    }
}

const handleFont = (event) => {
    wordData.font = event.target.value;
    $wordInput.style.fontFamily = wordData.font;
    sendData('font', wordData.font);
}

const handleStyle = (event) => {
    const value = event.target.value;
    const isChecked = event.target.checked;

    if (value === "bold") {
        //verkorte if else notatie: als fontWeight isChecked --> bold, anders normal
        isChecked ? wordData.bold = "700" : wordData.bold = "normal";
        $wordInput.style.fontWeight = wordData.bold;
        sendData('bold', wordData.bold);
    }

    if (value === "italic") {
        isChecked ? wordData.italic = "italic" : wordData.italic = "normal";
        $wordInput.style.fontStyle = wordData.italic;
        sendData("italic", wordData.italic);
    }

    if (value === "underline") {
        isChecked ? wordData.underline = "underline" : wordData.underline = "none";
        $wordInput.style.textDecoration = wordData.underline;
        sendData('underline', wordData.underline);
    }
}

const handleFlip = (event) => {
    const value = event.target.value;
    const isChecked = event.target.checked;

    if (value === "flipHorizontal") {
        isChecked ? wordData.flipHorizontal = -1 : wordData.flipHorizontal = 1;
        sendData("flipHorizontal", wordData.flipHorizontal);
    }

    if (value === "flipVertical") {
        isChecked ? wordData.flipVertical = -1 : wordData.flipVertical = 1;
    }

    changeTransform();
}

//------------------------------ RANDOM WORD API ------------------------------//
//--- select data ---//
const getData = async (url) => {
    console.log('Start loading the JSON file');
    const response = await fetch(url);
    const data = await response.json();
    console.log('Finished loading the JSON');
    return data[0].word;
}

const handleRandomWord = async () => {
    const word = await getData(apiRandomWord)
    $wordInput.value = word;
    handleWordInput();
}

//------------------------------ ChangeStates ------------------------------//
const handleRedo = () => {
    if ($buttonRedo.disabled) return; // Prevent further clicks
    $buttonRedo.disabled = true; // Disable button

    sendData('undoRedo', 'redo');
    totWordsShoot++;
    totTimesRedo--;
    ChangeStates();

    setTimeout(() => {
        $buttonRedo.disabled = false; // Re-enable button after 500ms
    }, 300);
}

const handleUndo = () => {
    if ($buttonUndo.disabled) return; // Prevent further clicks
    $buttonUndo.disabled = true; // Disable button

    sendData('undoRedo', 'undo');
    totWordsShoot--;
    totTimesRedo++;
    ChangeStates();

    setTimeout(() => {
        $buttonUndo.disabled = false; // Re-enable button after 500ms
    }, 300);

}

const ChangeStates = () => {
    if (totWordsShoot > 0) {
        $buttonDownload.style.opacity = '1';
        $buttonDelete.style.opacity = '1';
        $buttonUndo.style.opacity = '1';

        $buttonDelete.addEventListener('click', () => {
            $playDelete.classList.remove('hidden');
        });

        $buttonDownload.addEventListener('click', () => {
            $playDownload.classList.remove('hidden');
        });

        $buttonUndo.addEventListener('click', () => handleUndo());

    } else {
        $buttonDownload.style.opacity = '0.5';
        $buttonDelete.style.opacity = '0.5';
        $buttonUndo.style.opacity = '0.5';

        $buttonDelete.removeEventListener('click', () => {
            $playDelete.classList.remove('hidden');
        });

        $buttonDownload.removeEventListener('click', () => {
            $playDownload.classList.remove('hidden');
        });


        $buttonUndo.removeEventListener('click', () => handleUndo());
    }

    if (totTimesRedo > 0) {
        $buttonRedo.style.opacity = '1';
        $buttonRedo.addEventListener('click', () => handleRedo());

    } else {
        $buttonRedo.style.opacity = '0.5';
        $buttonRedo.removeEventListener('click', () => handleRedo());
    }
}


//------------//
const instructionAnimationSwipeWord = () => {
    console.log($wordForm.offsetHeight);

    gsap.set('.swipe--word', {
        y: ($wordForm.offsetHeight + 50)
    });

    const swipeWordTl = gsap.timeline({
        repeat: -1,
    });

    swipeWordTl
        .to('.swipe--word', {
            opacity: 1,
            duration: 0.4,
            ease: "power3.out"
        }, "<")
        .to('.swipe--word', {
            y: 200,
            duration: 3.5,
            ease: "expo.out"
        }, "<")
        .to('.swipe--word', {
            opacity: 0,
            duration: 0.5,
            delay: 0.2,
            ease: "power3.in"
        }, "<+2.8");
}

const instructionAnimationRotateWord = () => {
    gsap.set('.rotate--word', {
        y: 70,
        x: -100
    });

    gsap.to('.rotate--word', {
        x: 140,
        repeat: -1,
        yoyo: true,
        ease: "power1.inOut",
        duration: 5,
    });
}

//------------------------------ SEND DATA ------------------------------//
const sendData = (type, values) => {
    const data = {
        type: type,
        value: values
    }

    peer.send(JSON.stringify(data));
}
//------------------------------ INIT ------------------------------//
const init = () => {
    initSocket();
    //btn om gyroscoop op te starten
    $buttonGyroScoop.addEventListener('click', e => handleStartGyro(e));

    $buttonSave.addEventListener('click', () => setState(STATE_play));
    $buttonBack.forEach(button => {
        button.addEventListener('click', () => setState(prevState()));
    });

    $buttonCalibrate.addEventListener('click', () => {
        setState(STATE_kalibration);
        sendData('state', 'calibration');
    });

    //delete artwork
    $buttonDeleteDelete.addEventListener('click', () => {
        sendData('action', 'delete');
        setState(STATE_play);

        totTimesRedo = 0;
        totWordsShoot = 0;
        ChangeStates();

        $playDelete.classList.add('hidden');
    });
    $buttonDeleteCancel.addEventListener('click', () => {
        $playDelete.classList.add('hidden');
    })

    //save artwork
    $buttonDownloadDownload.addEventListener('click', () => {
        sendData('action', 'download');
        setState(STATE_play);

        totTimesRedo = 0;
        totWordsShoot = 0;
        ChangeStates();

        $playDownload.classList.add('hidden');
    });

    $buttonDownloadCancel.addEventListener('click', () => {
        $playDownload.classList.add('hidden');
    })

    //generate button
    $buttonGenerate.addEventListener('click', () => handleRandomWord());
    $fontInput.forEach(input => {
        input.addEventListener('change', (event) => handleFont(event));
    });
    $styleInput.forEach(input => {
        input.addEventListener('change', (event) => handleStyle(event));
    });
    $flipInput.forEach(input => {
        input.addEventListener('change', (event) => handleFlip(event));
    });
    $wordInput.addEventListener("input", (event) => handleWordInput(event));

    $playForm.addEventListener("submit", event => event.preventDefault())


    targetSocketId = getUrlParameter('id');
    console.log(targetSocketId);
    if (!targetSocketId) {
        alert(`Missing target ID in querystring`);
        return;
    }

    ChangeStates();
    $buttonCrazy.style.opacity = '0.5';

    setState(state);

    instructionAnimationSwipeWord();
    instructionAnimationRotateWord();
};

init();