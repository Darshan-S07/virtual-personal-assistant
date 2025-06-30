document.addEventListener("DOMContentLoaded", () => {
    const chatInput = document.getElementById("user-input");
    const sendButton = document.getElementById("send-btn");
    const chatLog = document.getElementById("chat-log");
    const micButton = document.getElementById("mic-button");
    const languageSelect = document.getElementById("language-select");
    let reminders = [];
    let recognition;
    function initializeRecognition() {
        if ("webkitSpeechRecognition" in window || "SpeechRecognition" in window) {
            const SpeechRecognition = window.SpeechRecognition || window.webkitSpeechRecognition;
            recognition = new SpeechRecognition();
            recognition.continuous = false;
            recognition.interimResults = false;

            recognition.onstart = () => {
                micButton.classList.add("listening");
            };

            recognition.onend = () => {
                micButton.classList.remove("listening");
            };

            recognition.onresult = (event) => {
                const transcript = event.results[0][0].transcript.trim();
                chatInput.value = transcript;
                sendMessage(); // Automatically send the recognized text
                chatInput.value="";
            };

            recognition.onerror = (event) => {
                console.error("Speech recognition error:", event.error);
                alert("Speech recognition error: " + event.error);
            };
        } else {
            alert("Speech Recognition is not supported in your browser.");
        }
    }

    // Update Recognition Language
    function updateRecognitionLanguage() {
        if (recognition) {
            recognition.lang = languageSelect.value;
        }
    }

    // Send Message
    async function sendMessage() {
        const userInput = chatInput.value.trim();
        const selectedLanguage = languageSelect.value;
        if (!userInput) return;

        // Add user input to chat log
        const userCommand = document.createElement("div");
        userCommand.className = "user-command";
        userCommand.textContent = userInput;
        chatLog.appendChild(userCommand);
        chatLog.scrollTop = chatLog.scrollHeight;

        // Send input and language to backend
        try {
            const response = await fetch("/process", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({ input: userInput, language: selectedLanguage }),
            });
            const data = await response.json();
            console.log(data);
            reminders=data.reminders
            console.log(reminders);
            if(data.response.startsWith("<table")){
                appendMessage(data.response);
                return;
            }
            if (data && data.response) {
                handleResponse(data.response, selectedLanguage);
            } else {
                handleResponse("Sorry, I couldn't understand that.", selectedLanguage);
            }
        } catch (error) {
            console.error("Error communicating with the server:", error);
            handleResponse("There was an error processing your request.", selectedLanguage);
        }

        chatInput.value = ""; // Clear the input field
    }

    // Handle Assistant's Response
    function handleResponse(response, language) {
        console.log(language)
        const assistantResponse = document.createElement("div");
        assistantResponse.className = "assistant-response";
        assistantResponse.textContent = response;
        chatLog.appendChild(assistantResponse);
        chatLog.scrollTop = chatLog.scrollHeight;
        if (response.length > 200) {
            console.log(" Use chunkAndSpeak for long responses");
            chunkAndSpeak(response, language);
        } else {
            console.log("Use regular TTS for short responses");
            speakResponse(response, language);
        }
    }
    function chunkAndSpeak(response, language) {
        const synth = window.speechSynthesis;
        const maxChunkSize = 100; // Maximum characters per chunk
        const chunks = response.match(new RegExp(`.{1,${maxChunkSize}}`, 'g')); // Split response into chunks
        let currentIndex = 0;
    
        // Map languages to fallbacks if necessary
        const languageFallbacks = {
            "te-IN": "hi-IN", // Telugu -> Hindi
            "kn-IN": "hi-IN", // Kannada -> Hindi
            "ml-IN": "hi-IN", // Malayalam -> Hindi
            "ta-IN": "hi-IN", // Tamil -> Hindi
        };
        const targetLanguage = languageFallbacks[language] || language;
    
        function speakNextChunk() {
            if (currentIndex >= chunks.length) return; // Stop when all chunks are spoken
    
            const chunk = chunks[currentIndex];
            const utterance = new SpeechSynthesisUtterance(chunk);
    
            // Set language
            utterance.lang = targetLanguage;
    
            // Select an appropriate voice
            const availableVoices = synth.getVoices();
            const selectedVoice = availableVoices.find((voice) => voice.lang === targetLanguage);
            if (selectedVoice) utterance.voice = selectedVoice;
    
            utterance.onend = () => {
                currentIndex++;
                speakNextChunk(); // Speak the next chunk
            };
    
            utterance.onerror = (event) => {
                console.error("Speech synthesis error:", event.error);
                alert("Error occurred during text-to-speech: " + event.error);
            };
    
            console.log(`Speaking chunk: ${chunk}`);
            synth.speak(utterance);
        }
        console.log("Speaking next word");
        speakNextChunk(); // Start speaking the first chunk
    }
    
    function speakResponse(response, language) {
        console.log("runnung speak reaponse");
        const synth = window.speechSynthesis;
        console.log(language);
        if (!synth) {
            alert("Sorry, your browser does not support Text-to-Speech.");
            return;
        }
    
        // Adjust language fallback for regional languages
        const languageMap = {
            "hi-IN": "hi-IN", // Hindi
            "te-IN": "hi-IN", // Telugu (fallback to Hindi)
            "ta-IN": "hi-IN", // Tamil (fallback to Hindi)
            "ml-IN": "hi-IN", // Malayalam (fallback to Hindi)
            "kn-IN": "hi-IN", // Kannada (fallback to Hindi)
        };
        console.log("language=",language);
        const effectiveLanguage = languageMap[language] || "en-US"; // Default fallback to English
        console.log("eff lang=",effectiveLanguage);
        const utterance = new SpeechSynthesisUtterance(response);
        utterance.lang = effectiveLanguage;
    
        // Handle voice selection dynamically
        const voices = synth.getVoices();
        const selectedVoice = voices.find((voice) => voice.lang === effectiveLanguage);
    
        if (selectedVoice) {
            utterance.voice = selectedVoice;
        } else {
            console.warn(`No suitable voice found for language: ${effectiveLanguage}`);
        }
    
        // Error handling for interruptions
        utterance.onerror = (event) => {
            console.error("Speech synthesis error:", event.error);
            alert("Error occurred during text-to-speech: " + event.error);
        };
    
        if (synth.speaking) {
            console.warn("Speech synthesis is ongoing. Waiting for it to finish...");
            return; // Let the ongoing speech finish
        }
        console.log("utter=",utterance);
        // Speak the response
        synth.speak(utterance);
    
        // Optional: Debugging logs
        console.log(`Speaking in language: ${effectiveLanguage}`, utterance);
    }    
    function checkReminders() {
        const now = new Date();
        const currentTime = `${String(now.getHours()).padStart(2, "0")}:${String(
            now.getMinutes()
        ).padStart(2, "0")}`; // Format HH:MM
    
        // Iterate over reminders and check if any should be triggered
        reminders.forEach((reminder, index) => {
            if (reminder.time === currentTime) {
                showReminder(reminder.message);
                const removedReminder = reminders.splice(index, 1)[0];
                // Send request to backend to delete the reminder
                deleteReminderFromBackend(removedReminder);
            }
        });
    }
    
    // Function to delete reminder in the backend
    async function deleteReminderFromBackend(reminder) {
        try {
            const response = await fetch("/delete_reminder", {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                body: JSON.stringify({
                    time: reminder.time,
                    message: reminder.message,
                }),
            });
            const result = await response.json();
            if (result.status === "success") {
                console.log("Reminder deleted successfully from backend.");
            } else {
                console.error("Failed to delete reminder in backend.");
            }
        } catch (error) {
            console.error("Error deleting reminder in backend:", error);
        }
    }
   
function showReminder(message) {
    const alertDiv = document.createElement("div");
    alertDiv.className = "alertrem";
    alertDiv.textContent = `Reminder: ${message}`;
    document.body.appendChild(alertDiv);
    speakResponse(alertDiv.textContent, languageSelect.value);
    setTimeout(() => {
        alertDiv.style.opacity = "0"; 
        setTimeout(() => alertDiv.remove(), 300); 
    }, 10000); 
}
    sendButton.addEventListener("click", sendMessage);

    micButton.addEventListener("click", () => {
        if (recognition) {
            recognition.start();
        } else {
            alert("Speech Recognition is not supported in your browser.");
        }
    });

    chatInput.addEventListener("keypress", (event) => {
        if (event.key === "Enter") {
            sendMessage();
            chatInput.value = ""
        }
    });

    languageSelect.addEventListener("change", updateRecognitionLanguage);

    // Initialize Speech Recognition
    initializeRecognition();

    // Set Default Language
    updateRecognitionLanguage();
    function appendMessage(message, isUser = false) {
        const chatContainer = document.getElementById("chat-log");
        const messageElement = document.createElement("div");
        messageElement.classList.add("chat-message");
    
        // Check if the message contains a table
        if (message.startsWith("<table")) {
            messageElement.innerHTML = message; // Render as HTML
        } else {
            messageElement.textContent = message; // Render as plain text
        }
    
        if (isUser) {
            messageElement.classList.add("user-message");
        } else {
            messageElement.classList.add("bot-message");
        }
    
        chatContainer.appendChild(messageElement);
        chatContainer.scrollTop = chatContainer.scrollHeight;
    }
    setInterval(checkReminders, 1000);
});