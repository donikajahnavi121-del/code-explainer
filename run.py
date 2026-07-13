import os
import sys
import subprocess

def run_cmd(args):
    print(f"Running: {' '.join(args)}")
    subprocess.run(args, check=True)

def main():
    # Define paths
    venv_dir = os.path.join(os.path.dirname(__file__), "venv")
    requirements = os.path.join(os.path.dirname(__file__), "requirements.txt")
    
    # 1. Create virtual environment if it doesn't exist
    if not os.path.isdir(venv_dir):
        print("Creating virtual environment...")
        run_cmd([sys.executable, "-m", "venv", venv_dir])
    else:
        print("Virtual environment already exists.")
        
    # Determine python and pip paths inside venv
    if os.name == "nt":
        venv_python = os.path.join(venv_dir, "Scripts", "python.exe")
        venv_pip = os.path.join(venv_dir, "Scripts", "pip.exe")
    else:
        venv_python = os.path.join(venv_dir, "bin", "python")
        venv_pip = os.path.join(venv_dir, "bin", "pip")
        
    # 2. Install/Upgrade dependencies
    print("Installing/upgrading dependencies...")
    run_cmd([venv_python, "-m", "pip", "install", "--upgrade", "pip"])
    run_cmd([venv_pip, "install", "-r", requirements])
    
    # 3. Launch FastAPI server
    print("Starting FastAPI app on http://localhost:8000...")
    # Run uvicorn via python module to avoid execution policy errors on Windows
    subprocess.run([venv_python, "-m", "uvicorn", "app.main:app", "--reload", "--host", "127.0.0.1", "--port", "8000"])

if __name__ == "__main__":
    main()
