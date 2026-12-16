package com.ecommerce.backend.controllers;

import com.ecommerce.backend.dtos.ChatRequest;
import com.ecommerce.backend.dtos.ChatResponse;
import com.ecommerce.backend.services.ChatService;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.web.bind.annotation.*;

@RestController
@RequestMapping("/api/chat")
public class ChatController {

    @Autowired
    private ChatService chatService;

    @PostMapping
    public ChatResponse chat(@RequestBody ChatRequest request) {
        return chatService.chat(request);
    }
}
