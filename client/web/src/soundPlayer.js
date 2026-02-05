export class SoundPlayer {
    constructor(volume = 1.0, poolSize = 3) {
        this.volume = volume;
        this.poolSize = poolSize;
        this.audioPools = {};
        this.loopInstances = {};
    }
    createAudioElement(audioPath) {
        const audio = new Audio(audioPath);
        audio.volume = this.volume;
        audio.addEventListener('ended', () => {
            if (this.audioPools[audioPath]) {
                this.audioPools[audioPath].push(audio);
            }
        });
        return audio;
    }
    add(audioPath) {
        if (!this.audioPools[audioPath]) {
            this.audioPools[audioPath] = [];
            // We NO LONGER pre-create audio elements here.
            // They will be created lazily in play() within a user gesture.
        }
    }
    setVolume(volume) {
        this.volume = volume;
        Object.values(this.audioPools).forEach((audioPool) => {
            audioPool.forEach((audio) => {
                audio.volume = volume;
            });
        });
        Object.values(this.loopInstances).forEach((audio) => {
            audio.volume = volume * (audio._volumeScale || 1.0);
        });
    }
    play(audioPath) {
        const audioPool = this.audioPools[audioPath];
        if (!audioPool) {
            console.error(`Sound not registered: ${audioPath}`);
            return;
        }

        let audio;
        if (audioPool.length === 0) {
            console.log(`SoundPlayer: Creating new instance for ${audioPath} (pool empty)`);
            audio = this.createAudioElement(audioPath);
        } else {
            audio = audioPool.pop();
        }

        if (audio) {
            audio.play().catch(error => {
                console.error(`Error playing sound ${audioPath}:`, error);
                // If it failed to play, put it back in the pool so it's not lost
                this.audioPools[audioPath].push(audio);
            });
        }
    }
    playAll() {
        Object.values(this.audioPools).forEach((audioPool) => {
            if (audioPool.length > 0) {
                const audio = audioPool.pop();
                if (audio) {
                    audio.play();
                }
            }
        });
    }
    stopAll() {
        Object.values(this.audioPools).forEach((audioPool) => {
            audioPool.forEach((audio) => {
                audio.pause();
                audio.currentTime = 0;
            });
        });
        Object.values(this.loopInstances).forEach((audio) => {
            audio.pause();
            audio.currentTime = 0;
        });
    }

    playLoop(audioPath, volumeScale = 1.0) {
        if (this.loopInstances[audioPath]) {
            console.warn(`Looping sound already playing: ${audioPath}`);
            return;
        }
        const audio = new Audio(audioPath);
        audio._volumeScale = volumeScale;
        audio.volume = this.volume * volumeScale;
        audio.loop = true;
        this.loopInstances[audioPath] = audio;
        const playPromise = audio.play();
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                if (error.name === 'NotAllowedError') {
                    console.warn(`Autoplay blocked for loop: ${audioPath}. Waiting for interaction...`);
                    const onInteraction = () => {
                        audio.play().catch(e => console.error("Failed to play loop after interaction:", e));
                        window.removeEventListener('mousedown', onInteraction);
                        window.removeEventListener('keydown', onInteraction);
                    };
                    window.addEventListener('mousedown', onInteraction);
                    window.addEventListener('keydown', onInteraction);
                } else {
                    console.error("Error playing loop:", error);
                }
            });
        }
    }
}
