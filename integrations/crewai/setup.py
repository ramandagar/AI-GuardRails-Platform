"""Setup for guardrails-crewai package."""

from setuptools import setup, find_packages

setup(
    name="guardrails-crewai",
    version="1.0.0",
    description="CrewAI integration for the AI Guardrails Platform",
    long_description=open("README.md").read(),
    long_description_content_type="text/markdown",
    author="AI Guardrails Platform",
    license="MIT",
    packages=find_packages(),
    python_requires=">=3.8",
    install_requires=[
        "guardrails-platform>=1.0.0",
    ],
    extras_require={
        "crewai": ["crewai>=0.1.0"],
    },
    classifiers=[
        "Development Status :: 4 - Beta",
        "Intended Audience :: Developers",
        "License :: OSI Approved :: MIT License",
        "Programming Language :: Python :: 3",
        "Programming Language :: Python :: 3.8",
        "Programming Language :: Python :: 3.9",
        "Programming Language :: Python :: 3.10",
        "Programming Language :: Python :: 3.11",
        "Programming Language :: Python :: 3.12",
        "Topic :: Software Development :: Libraries",
        "Topic :: Scientific/Engineering :: Artificial Intelligence",
    ],
    keywords="crewai guardrails ai-safety agent",
)
