package main

import "testing"

func TestSubsystemName(t *testing.T) {
	if subsystemName(2) != "GUI" {
		t.Fatal(subsystemName(2))
	}
	if subsystemName(3) != "Console" {
		t.Fatal(subsystemName(3))
	}
}

func TestContainsASCII(t *testing.T) {
	if !containsASCII([]byte("foo0.3.0bar"), "0.3.0") {
		t.Fatal("missing")
	}
}
