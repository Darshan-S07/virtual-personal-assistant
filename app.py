from flask import Flask, render_template, request, redirect, url_for, flash, session,jsonify
from flask_sqlalchemy import SQLAlchemy
from flask_migrate import Migrate
from werkzeug.security import check_password_hash,generate_password_hash
from googletrans import Translator
from gtts import gTTS
import google.generativeai as genai
import datetime 
import time
import requests
import webbrowser
import os
from dotenv import load_dotenv
app = Flask(__name__)
app.config['SQLALCHEMY_DATABASE_URI'] = 'sqlite:///app.db'
app.config['SECRET_KEY'] = 'your_secret_key'
translator = Translator()
db = SQLAlchemy(app)
migrate = Migrate(app, db)
class User(db.Model):
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(150), unique=True, nullable=False)
    email = db.Column(db.String(150), unique=True, nullable=False)
    password = db.Column(db.String(150), nullable=False)
    assistant_name = db.Column(db.String(150), nullable=False)
app.app_context().push()
with app.app_context():
    db.create_all()
global username
load_dotenv()

@app.route('/')
def index():
    return redirect(url_for('login'))
reminders = []
to_do_list = []
usernames=[]
assistantname={}
WEATHER_API_KEY = os.getenv("WEATHER_API_KEY")
NEWS_API_KEY = os.getenv("NEWS_API_KEY")
GOOGLE_API_KEY=os.getenv("GOOGLE_API_KEY")
def manage_reminders(data):
    """
    Function to manage reminders like setting and displaying them.
    """
    global reminders
    user_input = data.get('user_input', '').lower()
    response = {}

    if "set reminder" in user_input:
        try:
            reminder_text, time_str = user_input.replace("set reminder", "").strip().rsplit(" at ", 1)
            reminder_time = time.strptime(time_str, "%H:%M")  # Time format: HH:MM
            reminders.append({"text": reminder_text, "time": time_str})
            response['message'] = f"Reminder '{reminder_text}' set for {time_str}."
        except ValueError:
            response['message'] = "Invalid reminder format. Use: 'Set reminder <message> at HH:MM'."
    elif "show reminders" in user_input:
        response['reminders'] = reminders
    else:
        response['message'] = "Command not recognized for reminders."

    return jsonify(response)
def manage_todo(data):
    """
    Function to manage to-do list operations like adding and displaying tasks.
    """
    global to_do_list
    user_input = data.get('user_input', '').lower()
    response = {}

    if "add to-do" in user_input:
        task = user_input.replace("add to-do", "").strip()
        to_do_list.append(task)
        response['message'] = f"Task '{task}' added to your to-do list."
        response['to_do_list'] = to_do_list
    elif "show to-do list" in user_input:
        response['to_do_list'] = to_do_list
    else:
        response['message'] = "Command not recognized for To-Do list."

    return jsonify(response)
@app.route('/process', methods=['POST'])
def process_input():
    data = request.json
    user_input = data.get("input", "").strip().lower()
    language = data.get("language", "en").split("-")[0]
    usern = str(session.get('username', 'User'))
    assistantname = str(session.get('assistant_name', 'Assistant'))
    print(f"User input received: {user_input}")
    if language!="en":
        user_input = translator.translate(user_input, dest="en").text.lower()
    # Debugging statement
    print(f"User input received: {user_input}")
    response = ""

    # Input commands handling
    if "hi" == user_input:
        response = f"Hello {usern}, I am {assistantname}. How may I help you?"
    elif "weather" in user_input:
        location = user_input.split("in")[-1].strip()
        response = get_weather(location)
    elif "news" in user_input:
        response = get_news()
    elif user_input.startswith("add todo"):
        task = user_input[8:].strip()
        if task:
            to_do_list.append(task)
            response = f"Added to To-Do List: {task}"
        else:
            response = "No task provided for the To-Do list."
    elif user_input.startswith("add reminder"):
        try:
            details = user_input[13:].strip()
            time, message = details.split(" ", 1)
            reminder_time = datetime.datetime.strptime(time, "%H:%M").time()
            reminders.append({"time": reminder_time.strftime("%H:%M"), "message": message})
            response = f"Reminder set for {time}: {message}"
        except (ValueError, IndexError):
            response = "Invalid format. Use 'add reminder HH:MM message'."
    elif user_input == "show todos":
        if to_do_list:
            response = generate_table(to_do_list, "To-Do List")
        else:
            response = "Your To-Do List is empty."
    elif user_input == "show reminders":
        if reminders:
            formatted_reminders = [f"{r['message']} at {r['time']}" for r in reminders]
            response = generate_table(formatted_reminders, "Reminders")
        else:
            response = "You have no reminders."
    elif "open google" in user_input:
        webbrowser.open("https://www.google.com")
        response="Opening Google..."
    elif "what is the time" in user_input:
        now = datetime.datetime.now()
        current_time = now.strftime("%H:%M:%S")
        response=f"The current time is {current_time}."
    elif "open youtube" in user_input:
        webbrowser.open("https://www.youtube.com")
        response="Opening YouTube..."
    elif "search" in user_input:
        query = user_input.replace("search", "").strip()
        webbrowser.open(f"https://www.google.com/search?q={query}")
        response=f"Searching for {query}..."
    else:
        # response = "Sorry, I didn't understand that. Please try again later."
        genai.configure(api_key=GOOGLE_API_KEY)
        model = genai.GenerativeModel("gemini-1.5-flash")
        response = model.generate_content(user_input).text

    # Translate response
    translated_response = translator.translate(response, dest=language).text
    print(translated_response)
    return jsonify({"response": translated_response,"reminders": reminders})

def get_weather(location):
    try:
        url = f"http://api.openweathermap.org/data/2.5/weather?q={location}&appid={WEATHER_API_KEY}&units=metric"
        data = requests.get(url).json()
        if data.get("cod") != 200:
            return f"Couldn't fetch weather for {location}."
        weather = data["weather"][0]["description"]
        temp = data["main"]["temp"]
        return f"The weather in {location} is {weather} with a temperature of {temp}°C."
    except Exception as e:
        print(e)
        return "Unable to fetch weather information at the moment."
def generate_table(items, title):
    """Generate an HTML table string."""
    table = f"<table border='1' style='width: 100%; text-align: left; border-collapse: collapse;'>"
    table += f"<caption style='font-weight: bold; text-align: left; margin-bottom: 10px;'>{title}</caption>"
    table += "<thead><tr><th>#</th><th>Item</th></tr></thead><tbody>"
    for index, item in enumerate(items, 1):
        table += f"<tr><td>{index}</td><td>{item}</td></tr>"
    table += "</tbody></table>"
    return table
def get_news():
    try:
        url = f"https://newsapi.org/v2/top-headlines?country=us&apiKey={NEWS_API_KEY}"
        data = requests.get(url).json()
        if data.get("status") != "ok":
            return "Couldn't fetch news updates."
        headlines = [article["title"] for article in data["articles"][:5]]
        return "Here are the top news headlines:\n" + "\n".join(headlines)
    except Exception as e:
        print(e)
        return "Unable to fetch news updates at the moment."
@app.route('/signup', methods=['GET', 'POST'])
def signup():
    if request.method == 'POST':
        username = request.form['username']
        email = request.form['email']
        password = request.form['password']
        assistant_name = request.form['assistant_name']
        assistantname[username]=assistant_name
        existing_user = User.query.filter_by(username=username).first()
        if existing_user:
            error_message = "An account with this username already exists. Please choose a different username."
            return render_template('signup.html', error_message=error_message)
        # Check if the email already exists
        existing_user = User.query.filter_by(email=email).first()
        if existing_user:
            error_message = "An account with this email already exists. Please log in or use a different email."
            return render_template('signup.html', error_message=error_message)

        # Create a new user
        hashed_password = generate_password_hash(password, method='pbkdf2:sha256')
        new_user = User(username=username, email=email, password=hashed_password, assistant_name=assistant_name)
        
        db.session.add(new_user)
        db.session.commit()
        
        return redirect(url_for('login'))

    return render_template('signup.html')

@app.route('/login', methods=['GET', 'POST'])
def login():
    if request.method == 'POST':
        username = request.form['username']
        password = request.form['password']
        user = User.query.filter_by(username=username).first()
        usernames.append(username)
        if user and check_password_hash(user.password, password):
            session['username'] = user.username
            session['assistant_name'] = user.assistant_name
            return redirect('/assistant')
        else:
            error = "Invalid username or password."
            return render_template('login.html', error=error)

    return render_template('login.html')
@app.route('/assistant')
def assistant():
    if 'username' not in session:
        return redirect('/login')
    assistant_name = session.get('username', 'Assistant')
    return render_template('assistant.html', assistant_name=assistant_name)

@app.route('/logout')
def logout():
    session.clear()
    flash("Logged out successfully.")
    return redirect(url_for('login'))
@app.route('/delete_reminder', methods=['POST'])
def delete_reminder():
    data = request.json
    reminder_time = data.get("time")
    reminder_message = data.get("message")

    # Remove the matching reminder from the backend reminders list
    global reminders
    reminders = [
        reminder for reminder in reminders
        if not (reminder["time"] == reminder_time and reminder["message"] == reminder_message)
    ]

    return jsonify({"status": "success", "message": "Reminder deleted successfully"})

if __name__ == '__main__':
    app.run(debug=True)